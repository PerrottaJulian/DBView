using DbView.Host.Security;
using Xunit;

namespace DbView.Host.Tests;

public sealed class BridgeOriginPolicyTests
{
    [Theory]
    [InlineData("https://app.local")]
    [InlineData("https://app.local/")]
    [InlineData("https://app.local/index.html")]
    [InlineData("https://app.local/assets/main.js")]
    public void ProductionPolicy_AllowsVirtualHostOrigins(string uri)
    {
        var policy = new BridgeOriginPolicy();

        Assert.True(policy.IsAllowedNavigationUri(uri));
        Assert.True(policy.IsAllowedMessageSource(uri));
        Assert.True(policy.IsAllowedResourceUri(uri));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("http://app.local/index.html")]
    [InlineData("https://app.local:8443/index.html")]
    [InlineData("https://app.local.evil.com/index.html")]
    [InlineData("https://example.com")]
    [InlineData("file:///C:/DbView/index.html")]
    [InlineData("javascript:alert(1)")]
    [InlineData("data:text/html,<h1>x</h1>")]
    [InlineData("https://user@app.local/index.html")]
    [InlineData("ws://app.local/ws")]
    public void ProductionPolicy_RejectsUntrustedOrNonVirtualOrigins(string? uri)
    {
        var policy = new BridgeOriginPolicy();

        Assert.False(policy.IsAllowedNavigationUri(uri));
        Assert.False(policy.IsAllowedMessageSource(uri));
        Assert.False(policy.IsAllowedResourceUri(uri));
    }

    [Fact]
    public void DevServerPolicy_AllowsExactLoopbackOriginAndHmrWebSocket()
    {
        var policy = new BridgeOriginPolicy(new Uri("http://127.0.0.1:5173"));

        Assert.True(policy.IsAllowedNavigationUri("http://127.0.0.1:5173/"));
        Assert.True(policy.IsAllowedMessageSource("http://127.0.0.1:5173/index.html"));
        Assert.True(policy.IsAllowedResourceUri("ws://127.0.0.1:5173/"));

        Assert.False(policy.IsAllowedNavigationUri("http://127.0.0.1:5174/"));
        Assert.False(policy.IsAllowedNavigationUri("https://app.local/index.html"));
        Assert.False(policy.IsAllowedNavigationUri("http://localhost:5173/"));
    }

    [Theory]
    [InlineData("https://127.0.0.1:5173")]
    [InlineData("http://example.com:5173")]
    [InlineData("http://user@127.0.0.1:5173")]
    public void Constructor_RejectsInvalidDevServerOrigins(string rawUri)
    {
        Assert.Throws<ArgumentException>(() => new BridgeOriginPolicy(new Uri(rawUri)));
    }
}
