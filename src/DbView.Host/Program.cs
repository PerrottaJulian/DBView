using DbView.Core.Bridge;
using DbView.Host.Bridge;
using DbView.Host.Bridge.Handlers;
using DbView.Host.Host;
using DbView.Host.Security;

namespace DbView.Host;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();

        var options = WebViewHostOptions.CreateDefault();
        var originPolicy = new BridgeOriginPolicy(options.DevServerUri);

        IBridgeCommandHandler[] handlers =
        [
            new PingCommandHandler(),
        ];

        var dispatcher = new BridgeDispatcher(originPolicy, handlers);

        using var mainForm = new MainForm(options, dispatcher, originPolicy);
        Application.Run(mainForm);
    }
}
