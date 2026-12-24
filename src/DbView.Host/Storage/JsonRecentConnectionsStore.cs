using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Connections;

namespace DbView.Host.Storage;

/// <summary>
/// Persists up to 10 non-sensitive recent database entries in a local JSON file
/// under <c>%AppData%\DbView\recents.json</c>.
/// </summary>
public sealed class JsonRecentConnectionsStore : IRecentConnectionsStore, IDisposable
{
    public const int MaxEntries = 10;
    private const int CurrentStoreVersion = 1;

    private readonly string _filePath;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public JsonRecentConnectionsStore(string? filePath = null)
    {
        if (string.IsNullOrWhiteSpace(filePath))
        {
            var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            _filePath = Path.Combine(appData, "DbView", "recents.json");
        }
        else
        {
            _filePath = Path.GetFullPath(filePath);
        }
    }

    public string FilePath => _filePath;

    public async Task<IReadOnlyList<RecentConnectionEntry>> ListAsync(CancellationToken cancellationToken)
    {
        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var items = await LoadUnsafeAsync(cancellationToken).ConfigureAwait(false);
            return items
                .OrderByDescending(i => i.LastOpenedUtc)
                .Take(MaxEntries)
                .Select(i => i with { ExistsOnDisk = File.Exists(i.TargetPath) })
                .ToArray();
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<RecentConnectionEntry> RecordAsync(
        string engine,
        string targetPath,
        string displayName,
        CancellationToken cancellationToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(engine);
        ArgumentException.ThrowIfNullOrWhiteSpace(targetPath);

        var normalizedPath = Path.GetFullPath(targetPath);
        var normalizedName = string.IsNullOrWhiteSpace(displayName)
            ? Path.GetFileName(normalizedPath)
            : displayName.Trim();
        var id = ComputeEntryId(engine, normalizedPath);
        var entry = new RecentConnectionEntry(
            Id: id,
            DisplayName: normalizedName,
            Engine: engine,
            TargetPath: normalizedPath,
            LastOpenedUtc: DateTimeOffset.UtcNow,
            ExistsOnDisk: File.Exists(normalizedPath));

        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var items = await LoadUnsafeAsync(cancellationToken).ConfigureAwait(false);
            items.RemoveAll(existing =>
                string.Equals(existing.Id, id, StringComparison.Ordinal)
                || (string.Equals(existing.Engine, engine, StringComparison.OrdinalIgnoreCase)
                    && string.Equals(existing.TargetPath, normalizedPath, StringComparison.OrdinalIgnoreCase)));

            items.Insert(0, entry);

            if (items.Count > MaxEntries)
            {
                items.RemoveRange(MaxEntries, items.Count - MaxEntries);
            }

            await SaveUnsafeAsync(items, cancellationToken).ConfigureAwait(false);
            return entry;
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<bool> RemoveAsync(string id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            return false;
        }

        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var items = await LoadUnsafeAsync(cancellationToken).ConfigureAwait(false);
            var removedCount = items.RemoveAll(existing =>
                string.Equals(existing.Id, id, StringComparison.Ordinal));

            if (removedCount > 0)
            {
                await SaveUnsafeAsync(items, cancellationToken).ConfigureAwait(false);
                return true;
            }

            return false;
        }
        finally
        {
            _gate.Release();
        }
    }

    public void Dispose()
    {
        _gate.Dispose();
    }

    private async Task<List<RecentConnectionEntry>> LoadUnsafeAsync(CancellationToken cancellationToken)
    {
        if (!File.Exists(_filePath))
        {
            return [];
        }

        try
        {
            await using var stream = new FileStream(
                _filePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite,
                bufferSize: 4096,
                useAsync: true);

            var document = await JsonSerializer.DeserializeAsync<RecentsDocument>(
                stream,
                BridgeJsonOptions.Default,
                cancellationToken).ConfigureAwait(false);

            if (document?.Items is null)
            {
                return [];
            }

            return document.Items
                .Where(item =>
                    item is not null
                    && !string.IsNullOrWhiteSpace(item.Id)
                    && !string.IsNullOrWhiteSpace(item.Engine)
                    && !string.IsNullOrWhiteSpace(item.TargetPath))
                .OrderByDescending(item => item.LastOpenedUtc)
                .ToList();
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException)
        {
            return [];
        }
    }

    private async Task SaveUnsafeAsync(
        IReadOnlyList<RecentConnectionEntry> items,
        CancellationToken cancellationToken)
    {
        var directory = Path.GetDirectoryName(_filePath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        var tempPath = $"{_filePath}.{Guid.NewGuid():N}.tmp";
        var document = new RecentsDocument(CurrentStoreVersion, items);

        try
        {
            await using (var stream = new FileStream(
                tempPath,
                FileMode.Create,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 4096,
                useAsync: true))
            {
                await JsonSerializer.SerializeAsync(
                    stream,
                    document,
                    BridgeJsonOptions.Default,
                    cancellationToken).ConfigureAwait(false);
                await stream.FlushAsync(cancellationToken).ConfigureAwait(false);
            }

            File.Move(tempPath, _filePath, overwrite: true);
        }
        catch
        {
            if (File.Exists(tempPath))
            {
                try
                {
                    File.Delete(tempPath);
                }
                catch (IOException)
                {
                    // Best-effort cleanup of temp file.
                }
            }

            throw;
        }
    }

    private static string ComputeEntryId(string engine, string normalizedPath)
    {
        var key = $"{engine.ToLowerInvariant()}|{normalizedPath.ToUpperInvariant()}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        return Convert.ToHexStringLower(hash)[..16];
    }

    private sealed record RecentsDocument(
        int Version,
        IReadOnlyList<RecentConnectionEntry> Items);
}
