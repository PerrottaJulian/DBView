using DbView.Core.Connections;
using DbView.Core.Schema;

namespace DbView.Core.Bridge;

/// <summary>
/// Request payload for <c>sqlite.openPath</c>.
/// </summary>
public sealed record OpenSqlitePathPayload(string Path);

/// <summary>
/// Response payload for <c>sqlite.opened</c>.
/// </summary>
public sealed record SqliteOpenedPayload(
    DatabaseSchema Schema,
    RecentConnectionEntry? RecentEntry = null);

/// <summary>
/// Response payload for <c>sqlite.cancelled</c>.
/// </summary>
public sealed record SqliteCancelledPayload(bool Cancelled = true);

/// <summary>
/// Response payload for <c>recents.listed</c>.
/// </summary>
public sealed record RecentsListedPayload(IReadOnlyList<RecentConnectionEntry> Items);

/// <summary>
/// Request payload for <c>recents.remove</c>.
/// </summary>
public sealed record RemoveRecentPayload(string Id);

/// <summary>
/// Response payload for <c>recents.removed</c>.
/// </summary>
public sealed record RecentsRemovedPayload(string Id, bool Removed);
