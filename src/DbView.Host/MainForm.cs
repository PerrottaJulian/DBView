using DbView.Core.Bridge;
using DbView.Host.Bridge;
using DbView.Host.Host;
using DbView.Host.Security;
using Microsoft.Web.WebView2.Core;

namespace DbView.Host;

/// <summary>
/// Main desktop window hosting the local WebView2 surface and the hardened JSON bridge.
/// </summary>
public partial class MainForm : Form
{
    private readonly WebViewHostOptions? _options;
    private readonly BridgeDispatcher? _dispatcher;
    private readonly BridgeOriginPolicy? _originPolicy;
    private readonly CancellationTokenSource _shutdownCts = new();
    private CoreWebView2? _coreWebView;
    private Panel? _fallbackPanel;

    public MainForm()
    {
        InitializeComponent();
    }

    public MainForm(
        WebViewHostOptions options,
        BridgeDispatcher dispatcher,
        BridgeOriginPolicy originPolicy) : this()
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(dispatcher);
        ArgumentNullException.ThrowIfNull(originPolicy);

        _options = options;
        _dispatcher = dispatcher;
        _originPolicy = originPolicy;
    }

    private async void MainForm_Load(object? sender, EventArgs e)
    {
        if (DesignMode || _options is null || _dispatcher is null || _originPolicy is null)
        {
            return;
        }

        try
        {
            await InitializeWebViewAsync();
        }
        catch (WebView2RuntimeNotFoundException)
        {
            ShowHostFallbackPanel(
                "WebView2 Runtime no está instalado.",
                "DbView requiere Microsoft Edge WebView2 Runtime (Evergreen) para mostrar la interfaz local.");
        }
        catch (Exception)
        {
            ShowHostFallbackPanel(
                "No se pudo iniciar la interfaz de DbView.",
                "Ocurrió un error al inicializar WebView2. Cerrá e intentá abrir la aplicación nuevamente.");
        }
    }

    private async Task InitializeWebViewAsync()
    {
        if (_options is null || _originPolicy is null)
        {
            return;
        }

        var indexPath = Path.Combine(_options.WwwRootPath, "index.html");
        if (_options.UseVirtualHostMapping && !File.Exists(indexPath))
        {
            ShowHostFallbackPanel(
                "Falta compilar la interfaz de usuario.",
                $"No se encontró el archivo esperado en:\r\n{indexPath}\r\n\r\nEjecutá 'npm --prefix src/ui run build' y volvé a compilar DbView.Host.");
            return;
        }

        Directory.CreateDirectory(_options.UserDataFolder);

        var environment = await CoreWebView2Environment.CreateAsync(
            browserExecutableFolder: null,
            userDataFolder: _options.UserDataFolder);

        await _webView.EnsureCoreWebView2Async(environment);

        if (IsDisposed || _shutdownCts.IsCancellationRequested)
        {
            return;
        }

        var core = _webView.CoreWebView2;
        ConfigureWebViewSettings(core.Settings);

        if (_options.UseVirtualHostMapping)
        {
            core.SetVirtualHostNameToFolderMapping(
                BridgeOriginPolicy.VirtualHostName,
                _options.WwwRootPath,
                CoreWebView2HostResourceAccessKind.Allow);
        }

        _coreWebView = core;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += OnWebResourceRequested;
        core.NavigationStarting += OnNavigationStarting;
        core.NewWindowRequested += OnNewWindowRequested;
        core.WebMessageReceived += OnWebMessageReceived;

        core.Navigate(_options.InitialNavigationUri.AbsoluteUri);
    }

    private static void ConfigureWebViewSettings(CoreWebView2Settings settings)
    {
        settings.IsWebMessageEnabled = true;
        settings.AreDefaultScriptDialogsEnabled = false;
        settings.IsStatusBarEnabled = false;
        settings.IsGeneralAutofillEnabled = false;
        settings.IsPasswordAutosaveEnabled = false;

#if DEBUG
        settings.AreDevToolsEnabled = true;
        settings.AreDefaultContextMenusEnabled = true;
#else
        settings.AreDevToolsEnabled = false;
        settings.AreDefaultContextMenusEnabled = false;
#endif
    }

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (_originPolicy is null || !_originPolicy.IsAllowedNavigationUri(e.Uri))
        {
            e.Cancel = true;
        }
    }

    private void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
    }

    private void OnWebResourceRequested(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (_originPolicy is not null && _originPolicy.IsAllowedResourceUri(e.Request.Uri))
        {
            return;
        }

        if (_coreWebView is not null)
        {
            e.Response = _coreWebView.Environment.CreateWebResourceResponse(
                Stream.Null,
                403,
                "Blocked",
                "Content-Type: text/plain; charset=utf-8");
        }
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (_dispatcher is null || _shutdownCts.IsCancellationRequested)
        {
            return;
        }

        try
        {
            var context = ExtractRequestContext(e);
            await HandleWebMessageAsync(e.Source, e.WebMessageAsJson, context);
        }
        catch (OperationCanceledException)
        {
            // Window is closing; discard in-flight work.
        }
        catch (ObjectDisposedException)
        {
            // Form or WebView2 was disposed while responding.
        }
    }

    private static BridgeRequestContext ExtractRequestContext(CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.AdditionalObjects is null || e.AdditionalObjects.Count == 0)
        {
            return BridgeRequestContext.Empty;
        }

        var droppedPaths = new List<string>();
        foreach (var obj in e.AdditionalObjects)
        {
            if (obj is CoreWebView2File file && !string.IsNullOrWhiteSpace(file.Path))
            {
                droppedPaths.Add(file.Path);
            }
        }

        return droppedPaths.Count == 0
            ? BridgeRequestContext.Empty
            : new BridgeRequestContext(droppedPaths);
    }

    private async Task HandleWebMessageAsync(string? sourceUri, string rawJson, BridgeRequestContext context)
    {
        if (_dispatcher is null)
        {
            return;
        }

        var responseJson = await Task.Run(
            () => _dispatcher.DispatchAsync(sourceUri, rawJson, context, _shutdownCts.Token),
            _shutdownCts.Token).ConfigureAwait(false);

        if (responseJson is null || _shutdownCts.IsCancellationRequested || IsDisposed)
        {
            return;
        }

        await InvokeAsync(
            () =>
            {
                if (!IsDisposed && _webView.CoreWebView2 is not null)
                {
                    _webView.CoreWebView2.PostWebMessageAsJson(responseJson);
                }
            },
            _shutdownCts.Token);
    }

    private void MainForm_FormClosing(object? sender, FormClosingEventArgs e)
    {
        _shutdownCts.Cancel();

        if (_coreWebView is not null)
        {
            _coreWebView.WebResourceRequested -= OnWebResourceRequested;
            _coreWebView.NavigationStarting -= OnNavigationStarting;
            _coreWebView.NewWindowRequested -= OnNewWindowRequested;
            _coreWebView.WebMessageReceived -= OnWebMessageReceived;
            _coreWebView = null;
        }
    }

    private void ShowHostFallbackPanel(string title, string detail)
    {
        _webView.Visible = false;

        _fallbackPanel?.Dispose();
        var panel = new Panel
        {
            Dock = DockStyle.Fill,
            Padding = new Padding(32),
            BackColor = Color.FromArgb(15, 17, 21),
            ForeColor = Color.FromArgb(236, 240, 245),
        };

        var layout = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 1,
            RowCount = 2,
            AutoSize = true,
        };
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var titleLabel = new Label
        {
            AutoSize = true,
            Font = new Font("Segoe UI", 14F, FontStyle.Bold),
            ForeColor = Color.FromArgb(248, 250, 252),
            Margin = new Padding(0, 0, 0, 12),
            Text = title,
        };

        var detailLabel = new Label
        {
            AutoSize = true,
            Font = new Font("Segoe UI", 10F, FontStyle.Regular),
            ForeColor = Color.FromArgb(176, 184, 196),
            MaximumSize = new Size(760, 0),
            Text = detail,
        };

        layout.Controls.Add(titleLabel, 0, 0);
        layout.Controls.Add(detailLabel, 0, 1);
        panel.Controls.Add(layout);

        Controls.Add(panel);
        panel.BringToFront();
        _fallbackPanel = panel;
    }
}
