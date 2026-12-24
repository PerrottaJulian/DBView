using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Connections;
using DbView.Core.Schema;
using DbView.Host.Bridge.Handlers;
using DbView.Host.Host;
using Xunit;

namespace DbView.Host.Tests;

public sealed class SqliteBridgeHandlersTests : IDisposable
{
    private readonly string _tempDir;
    private readonly string _sqliteFile;
    private readonly string _txtFile;

    public SqliteBridgeHandlersTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"dbview-handlers-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempDir);
        _sqliteFile = Path.Combine(_tempDir, "demo.sqlite");
        _txtFile = Path.Combine(_tempDir, "notes.txt");
        File.WriteAllBytes(_sqliteFile, []);
        File.WriteAllText(_txtFile, "not a db");
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempDir))
        {
            Directory.Delete(_tempDir, recursive: true);
        }
    }

    [Fact]
    public async Task OpenSqliteDialog_Cancelled_ReturnsSqliteCancelledPayload()
    {
        var handler = new OpenSqliteDialogCommandHandler(
            new FakeDialogService(null),
            new FakeSchemaProvider(),
            new InMemoryRecentsStore());

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqlitePickAndOpen),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(BridgeMessageTypes.SqliteCancelled, result.ResponseType);
    }

    [Fact]
    public async Task OpenSqliteDialog_SelectedFile_ReturnsSchemaAndRecordsRecent()
    {
        var recents = new InMemoryRecentsStore();
        var handler = new OpenSqliteDialogCommandHandler(
            new FakeDialogService(_sqliteFile),
            new FakeSchemaProvider(),
            recents);

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqlitePickAndOpen),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(BridgeMessageTypes.SqliteOpened, result.ResponseType);
        var payload = result.Payload!.Value.Deserialize<SqliteOpenedPayload>(BridgeJsonOptions.Default)!;
        Assert.Equal("demo.sqlite", payload.Schema.Name);
        Assert.Single(recents.Items);
    }

    [Fact]
    public async Task OpenSqlitePath_MissingPayload_ReturnsInvalidPayload()
    {
        var handler = new OpenSqlitePathCommandHandler(new FakeSchemaProvider(), new InMemoryRecentsStore());

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqliteOpenPath),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal(BridgeErrorCodes.InvalidPayload, result.Error?.Code);
    }

    [Fact]
    public async Task OpenSqlitePath_ValidFile_ReturnsOpenedPayload()
    {
        var handler = new OpenSqlitePathCommandHandler(new FakeSchemaProvider(), new InMemoryRecentsStore());
        var request = CreateRequest(
            BridgeMessageTypes.SqliteOpenPath,
            new OpenSqlitePathPayload(_sqliteFile));

        var result = await handler.HandleAsync(request, BridgeRequestContext.Empty, CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(BridgeMessageTypes.SqliteOpened, result.ResponseType);
    }

    [Fact]
    public async Task OpenDroppedSqlite_NoFileInContext_ReturnsNoDroppedFile()
    {
        var handler = new OpenDroppedSqliteCommandHandler(new FakeSchemaProvider(), new InMemoryRecentsStore());

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqliteOpenDropped),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal(BridgeErrorCodes.NoDroppedFile, result.Error?.Code);
    }

    [Fact]
    public async Task OpenDroppedSqlite_UnsupportedExtension_ReturnsUnsupportedFileType()
    {
        var handler = new OpenDroppedSqliteCommandHandler(new FakeSchemaProvider(), new InMemoryRecentsStore());

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqliteOpenDropped),
            new BridgeRequestContext([_txtFile]),
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal(BridgeErrorCodes.UnsupportedFileType, result.Error?.Code);
    }

    [Fact]
    public async Task OpenDroppedSqlite_ValidSqliteFile_ReturnsOpenedPayload()
    {
        var recents = new InMemoryRecentsStore();
        var handler = new OpenDroppedSqliteCommandHandler(new FakeSchemaProvider(), recents);

        var result = await handler.HandleAsync(
            CreateRequest(BridgeMessageTypes.SqliteOpenDropped),
            new BridgeRequestContext([_sqliteFile]),
            CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Equal(BridgeMessageTypes.SqliteOpened, result.ResponseType);
        Assert.Single(recents.Items);
    }

    [Fact]
    public async Task ListAndRemoveRecents_ReturnExpectedPayloads()
    {
        var recents = new InMemoryRecentsStore();
        var entry = await recents.RecordAsync(DatabaseEngines.Sqlite, _sqliteFile, "demo.sqlite", CancellationToken.None);

        var listHandler = new ListRecentsCommandHandler(recents);
        var listResult = await listHandler.HandleAsync(
            CreateRequest(BridgeMessageTypes.RecentsList),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.True(listResult.IsSuccess);
        var listed = listResult.Payload!.Value.Deserialize<RecentsListedPayload>(BridgeJsonOptions.Default)!;
        Assert.Single(listed.Items);

        var removeHandler = new RemoveRecentCommandHandler(recents);
        var removeResult = await removeHandler.HandleAsync(
            CreateRequest(BridgeMessageTypes.RecentsRemove, new RemoveRecentPayload(entry.Id)),
            BridgeRequestContext.Empty,
            CancellationToken.None);

        Assert.True(removeResult.IsSuccess);
        var removed = removeResult.Payload!.Value.Deserialize<RecentsRemovedPayload>(BridgeJsonOptions.Default)!;
        Assert.True(removed.Removed);
        Assert.Empty(recents.Items);
    }

    private static BridgeEnvelope CreateRequest(string type, object? payload = null) =>
        new(
            BridgeProtocol.CurrentVersion,
            "req-1",
            BridgeMessageKinds.Request,
            type,
            payload is null ? null : JsonSerializer.SerializeToElement(payload, BridgeJsonOptions.Default));

    private sealed class FakeDialogService(string? selectedPath) : IFileDialogService
    {
        public Task<string?> PickSqliteFileAsync(CancellationToken cancellationToken) =>
            Task.FromResult(selectedPath);
    }

    private sealed class FakeSchemaProvider : ISchemaProvider
    {
        public string Engine => DatabaseEngines.Sqlite;

        public Task<DatabaseSchema> ReadSchemaAsync(SchemaConnectionTarget target, CancellationToken cancellationToken) =>
            Task.FromResult(new DatabaseSchema(
                Path.GetFileName(target.DataSource),
                DatabaseEngines.Sqlite,
                target.DataSource,
                SchemaVersion: "1",
                LoadedAtUtc: DateTimeOffset.UtcNow,
                Objects: [],
                Warnings: []));
    }

    private sealed class InMemoryRecentsStore : IRecentConnectionsStore
    {
        public List<RecentConnectionEntry> Items { get; } = [];

        public Task<IReadOnlyList<RecentConnectionEntry>> ListAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<RecentConnectionEntry>>(Items.ToArray());

        public Task<RecentConnectionEntry> RecordAsync(
            string engine,
            string targetPath,
            string displayName,
            CancellationToken cancellationToken)
        {
            var entry = new RecentConnectionEntry("id-" + Items.Count, displayName, engine, targetPath, DateTimeOffset.UtcNow);
            Items.Insert(0, entry);
            return Task.FromResult(entry);
        }

        public Task<bool> RemoveAsync(string id, CancellationToken cancellationToken) =>
            Task.FromResult(Items.RemoveAll(i => i.Id == id) > 0);
    }
}
