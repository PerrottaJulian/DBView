namespace DbView.Host.Security;

/// <summary>
/// Enforces strict origin validation for WebView2 navigation, network resources, and bridge messages.
/// </summary>
public sealed class BridgeOriginPolicy
{
    public const string VirtualHostName = "app.local";

    public static readonly Uri ProductionOrigin = new($"https://{VirtualHostName}");

    private readonly Uri? _allowedDevServerOrigin;

    public BridgeOriginPolicy(Uri? allowedDevServerOrigin = null)
    {
        if (allowedDevServerOrigin is not null && !IsValidDevServerOrigin(allowedDevServerOrigin))
        {
            throw new ArgumentException(
                "Development server origin must use http over loopback (127.0.0.1 or localhost) with an explicit port.",
                nameof(allowedDevServerOrigin));
        }

        _allowedDevServerOrigin = allowedDevServerOrigin is null
            ? null
            : new Uri($"{Uri.UriSchemeHttp}://{allowedDevServerOrigin.Host}:{allowedDevServerOrigin.Port}");
    }

    public static bool IsValidDevServerOrigin(Uri uri)
    {
        ArgumentNullException.ThrowIfNull(uri);

        if (!uri.IsAbsoluteUri || !string.IsNullOrEmpty(uri.UserInfo))
        {
            return false;
        }

        if (!string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!IsLoopbackHost(uri.Host))
        {
            return false;
        }

        return uri.Port is > 0 and <= 65535;
    }

    public bool IsAllowedNavigationUri(string? uriString)
    {
        if (!TryParseAbsoluteUri(uriString, out var uri))
        {
            return false;
        }

        return MatchesConfiguredOrigin(uri, allowWebSocket: false);
    }

    public bool IsAllowedMessageSource(string? sourceUriString) =>
        IsAllowedNavigationUri(sourceUriString);

    public bool IsAllowedResourceUri(string? uriString)
    {
        if (!TryParseAbsoluteUri(uriString, out var uri))
        {
            return false;
        }

        return MatchesConfiguredOrigin(uri, allowWebSocket: _allowedDevServerOrigin is not null);
    }

    private bool MatchesConfiguredOrigin(Uri uri, bool allowWebSocket)
    {
        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            return false;
        }

        if (_allowedDevServerOrigin is not null)
        {
            var allowedScheme = string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase)
                || (allowWebSocket && string.Equals(uri.Scheme, "ws", StringComparison.OrdinalIgnoreCase));

            return allowedScheme
                && string.Equals(uri.Host, _allowedDevServerOrigin.Host, StringComparison.OrdinalIgnoreCase)
                && uri.Port == _allowedDevServerOrigin.Port;
        }

        return string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)
            && string.Equals(uri.Host, VirtualHostName, StringComparison.OrdinalIgnoreCase)
            && uri.IsDefaultPort;
    }

    private static bool TryParseAbsoluteUri(string? uriString, out Uri uri)
    {
        if (string.IsNullOrWhiteSpace(uriString))
        {
            uri = null!;
            return false;
        }

        return Uri.TryCreate(uriString, UriKind.Absolute, out uri!);
    }

    private static bool IsLoopbackHost(string host) =>
        string.Equals(host, "127.0.0.1", StringComparison.OrdinalIgnoreCase)
        || string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase);
}
