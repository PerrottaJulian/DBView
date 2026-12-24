namespace DbView.Core.Bridge;

/// <summary>
/// Constants defining the versioned v1 JSON bridge protocol between host and UI.
/// </summary>
public static class BridgeProtocol
{
    public const string CurrentVersion = "1.0";
}

/// <summary>
/// Standard message envelope kinds supported by the v1 bridge protocol.
/// </summary>
public static class BridgeMessageKinds
{
    public const string Request = "request";
    public const string Response = "response";
    public const string Event = "event";
}

/// <summary>
/// Allowlisted command and response message types in v1.
/// </summary>
public static class BridgeMessageTypes
{
    public const string HostPing = "host.ping";
    public const string HostPong = "host.pong";
    public const string HostError = "host.error";
    public const string SqlitePickAndOpen = "sqlite.pickAndOpen";
    public const string SqliteOpenPath = "sqlite.openPath";
    public const string SqliteOpenDropped = "sqlite.openDropped";
    public const string SqliteOpened = "sqlite.opened";
    public const string SqliteCancelled = "sqlite.cancelled";
    public const string RecentsList = "recents.list";
    public const string RecentsListed = "recents.listed";
    public const string RecentsRemove = "recents.remove";
    public const string RecentsRemoved = "recents.removed";
}

/// <summary>
/// Machine-readable bridge error codes returned to the UI.
/// </summary>
public static class BridgeErrorCodes
{
    public const string InvalidJson = "INVALID_JSON";
    public const string UnsupportedProtocolVersion = "UNSUPPORTED_PROTOCOL_VERSION";
    public const string InvalidEnvelope = "INVALID_ENVELOPE";
    public const string InvalidPayload = "INVALID_PAYLOAD";
    public const string UnknownCommand = "UNKNOWN_COMMAND";
    public const string Cancelled = "REQUEST_CANCELLED";
    public const string InternalError = "INTERNAL_ERROR";
    public const string FileNotFound = "FILE_NOT_FOUND";
    public const string InvalidDatabaseFile = "INVALID_DATABASE_FILE";
    public const string UnsupportedFileType = "UNSUPPORTED_FILE_TYPE";
    public const string AccessDenied = "ACCESS_DENIED";
    public const string NoDroppedFile = "NO_DROPPED_FILE";
}
