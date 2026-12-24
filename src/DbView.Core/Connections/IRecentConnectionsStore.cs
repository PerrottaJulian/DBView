namespace DbView.Core.Connections;

/// <summary>
/// Persists non-sensitive recent database entries in user-scoped local storage.
/// </summary>
public interface IRecentConnectionsStore
{
    Task<IReadOnlyList<RecentConnectionEntry>> ListAsync(CancellationToken cancellationToken);

    Task<RecentConnectionEntry> RecordAsync(
        string engine,
        string targetPath,
        string displayName,
        CancellationToken cancellationToken);

    Task<bool> RemoveAsync(string id, CancellationToken cancellationToken);
}
