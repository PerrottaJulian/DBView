using DbView.Host.Security;

namespace DbView.Host.Host;

/// <summary>
/// Runtime configuration for hosting the local React UI inside WebView2.
/// </summary>
public sealed class WebViewHostOptions
{
    public const string DevServerEnvironmentVariable = "DBVIEW_DEV_SERVER_URL";

    public WebViewHostOptions(string wwwRootPath, string userDataFolder, Uri? devServerUri = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(wwwRootPath);
        ArgumentException.ThrowIfNullOrWhiteSpace(userDataFolder);

        if (devServerUri is not null && !BridgeOriginPolicy.IsValidDevServerOrigin(devServerUri))
        {
            throw new ArgumentException(
                "Development server URI must use http over loopback (127.0.0.1 or localhost).",
                nameof(devServerUri));
        }

        WwwRootPath = wwwRootPath;
        UserDataFolder = userDataFolder;
        DevServerUri = devServerUri;
    }

    public string WwwRootPath { get; }

    public string UserDataFolder { get; }

    public Uri? DevServerUri { get; }

    public bool UseVirtualHostMapping => DevServerUri is null;

    public Uri InitialNavigationUri =>
        DevServerUri ?? new Uri($"https://{BridgeOriginPolicy.VirtualHostName}/index.html");

    public static WebViewHostOptions CreateDefault()
    {
        var wwwRootPath = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var userDataFolder = Path.Combine(localAppData, "DbView", "WebView2");

        return new WebViewHostOptions(wwwRootPath, userDataFolder, ResolveDebugDevServerUri());
    }

    private static Uri? ResolveDebugDevServerUri()
    {
#if DEBUG
        var raw = Environment.GetEnvironmentVariable(DevServerEnvironmentVariable);
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        if (Uri.TryCreate(raw.Trim(), UriKind.Absolute, out var parsed)
            && BridgeOriginPolicy.IsValidDevServerOrigin(parsed))
        {
            return parsed;
        }
#endif
        return null;
    }
}
