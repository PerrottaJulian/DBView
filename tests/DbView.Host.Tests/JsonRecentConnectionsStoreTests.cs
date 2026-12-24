using DbView.Core.Schema;
using DbView.Host.Storage;
using Xunit;

namespace DbView.Host.Tests;

public sealed class JsonRecentConnectionsStoreTests : IDisposable
{
    private readonly string _tempDir;
    private readonly string _storePath;

    public JsonRecentConnectionsStoreTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"dbview-recents-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempDir);
        _storePath = Path.Combine(_tempDir, "recents.json");
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempDir))
        {
            Directory.Delete(_tempDir, recursive: true);
        }
    }

    [Fact]
    public async Task RecordAndList_DeduplicatesOrdersAndTracksExistsOnDisk()
    {
        var firstFile = Path.Combine(_tempDir, "first.sqlite");
        var secondFile = Path.Combine(_tempDir, "second.sqlite");
        await File.WriteAllBytesAsync(firstFile, []);
        await File.WriteAllBytesAsync(secondFile, []);

        using var store = new JsonRecentConnectionsStore(_storePath);
        await store.RecordAsync(DatabaseEngines.Sqlite, firstFile, "first.sqlite", CancellationToken.None);
        await store.RecordAsync(DatabaseEngines.Sqlite, secondFile, "second.sqlite", CancellationToken.None);
        await store.RecordAsync(DatabaseEngines.Sqlite, firstFile, "first.sqlite", CancellationToken.None);

        File.Delete(secondFile);

        var items = await store.ListAsync(CancellationToken.None);
        Assert.Equal(2, items.Count);
        Assert.Equal(firstFile, items[0].TargetPath);
        Assert.True(items[0].ExistsOnDisk);
        Assert.Equal(secondFile, items[1].TargetPath);
        Assert.False(items[1].ExistsOnDisk);
    }

    [Fact]
    public async Task RecordAsync_EnforcesMaxEntriesLimit()
    {
        using var store = new JsonRecentConnectionsStore(_storePath);

        for (var i = 0; i < JsonRecentConnectionsStore.MaxEntries + 4; i++)
        {
            var path = Path.Combine(_tempDir, $"db_{i:D2}.sqlite");
            await store.RecordAsync(DatabaseEngines.Sqlite, path, $"db_{i:D2}.sqlite", CancellationToken.None);
        }

        var items = await store.ListAsync(CancellationToken.None);
        Assert.Equal(JsonRecentConnectionsStore.MaxEntries, items.Count);
        Assert.Equal("db_13.sqlite", items[0].DisplayName);
    }

    [Fact]
    public async Task RemoveAsync_DeletesShortcutWithoutDeletingDatabaseFile()
    {
        var dbFile = Path.Combine(_tempDir, "keepme.sqlite");
        await File.WriteAllBytesAsync(dbFile, []);

        using var store = new JsonRecentConnectionsStore(_storePath);
        var entry = await store.RecordAsync(DatabaseEngines.Sqlite, dbFile, "keepme.sqlite", CancellationToken.None);

        var removed = await store.RemoveAsync(entry.Id, CancellationToken.None);
        var removedAgain = await store.RemoveAsync(entry.Id, CancellationToken.None);
        var items = await store.ListAsync(CancellationToken.None);

        Assert.True(removed);
        Assert.False(removedAgain);
        Assert.Empty(items);
        Assert.True(File.Exists(dbFile));
    }

    [Fact]
    public async Task ListAsync_CorruptedJson_ReturnsEmptyListSafely()
    {
        await File.WriteAllTextAsync(_storePath, "{broken-json");

        using var store = new JsonRecentConnectionsStore(_storePath);
        var items = await store.ListAsync(CancellationToken.None);

        Assert.Empty(items);
    }
}
