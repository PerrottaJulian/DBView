using DbView.Core.Bridge;
using DbView.Host.Bridge;
using DbView.Host.Bridge.Handlers;
using DbView.Host.Host;
using DbView.Host.Security;
using DbView.Host.Storage;
using DbView.Providers.Sqlite;

namespace DbView.Host;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();

        var options = WebViewHostOptions.CreateDefault();
        var originPolicy = new BridgeOriginPolicy(options.DevServerUri);
        var sqliteProvider = new SqliteSchemaProvider();
        using var recentsStore = new JsonRecentConnectionsStore();
        var fileDialogService = new WinFormsFileDialogService();

        IBridgeCommandHandler[] handlers =
        [
            new PingCommandHandler(),
            new OpenSqliteDialogCommandHandler(fileDialogService, sqliteProvider, recentsStore),
            new OpenSqlitePathCommandHandler(sqliteProvider, recentsStore),
            new OpenDroppedSqliteCommandHandler(sqliteProvider, recentsStore),
            new ListRecentsCommandHandler(recentsStore),
            new RemoveRecentCommandHandler(recentsStore),
        ];

        var dispatcher = new BridgeDispatcher(originPolicy, handlers);

        using var mainForm = new MainForm(options, dispatcher, originPolicy);
        fileDialogService.AttachOwner(mainForm);
        Application.Run(mainForm);
    }
}
