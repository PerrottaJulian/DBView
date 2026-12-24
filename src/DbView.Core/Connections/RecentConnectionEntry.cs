namespace DbView.Core.Connections;

/// <summary>
/// Non-sensitive metadata entry for a recently opened local database.
/// Never stores passwords or secrets.
/// </summary>
public sealed record RecentConnectionEntry(
    string Id,
    string DisplayName,
    string Engine,
    string TargetPath,
    DateTimeOffset LastOpenedUtc,
    bool ExistsOnDisk = true);
