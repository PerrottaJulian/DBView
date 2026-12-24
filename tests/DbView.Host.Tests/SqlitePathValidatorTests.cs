using DbView.Core.Bridge;
using DbView.Host.Security;
using Xunit;

namespace DbView.Host.Tests;

public sealed class SqlitePathValidatorTests : IDisposable
{
    private readonly string _tempDir;
    private readonly string _existingFile;

    public SqlitePathValidatorTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"dbview-validator-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempDir);
        _existingFile = Path.Combine(_tempDir, "valid.sqlite");
        File.WriteAllBytes(_existingFile, []);
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempDir))
        {
            Directory.Delete(_tempDir, recursive: true);
        }
    }

    [Fact]
    public void TryValidateExistingFilePath_ValidFile_ReturnsTrueAndNormalizedPath()
    {
        var ok = SqlitePathValidator.TryValidateExistingFilePath($"  {_existingFile}  ", out var fullPath, out _, out _);

        Assert.True(ok);
        Assert.Equal(_existingFile, fullPath);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("relative/path.sqlite")]
    public void TryValidateExistingFilePath_EmptyOrRelative_ReturnsInvalidPayload(string? rawPath)
    {
        var ok = SqlitePathValidator.TryValidateExistingFilePath(rawPath, out _, out var code, out _);

        Assert.False(ok);
        Assert.Equal(BridgeErrorCodes.InvalidPayload, code);
    }

    [Fact]
    public void TryValidateExistingFilePath_Directory_ReturnsUnsupportedFileType()
    {
        var ok = SqlitePathValidator.TryValidateExistingFilePath(_tempDir, out _, out var code, out _);

        Assert.False(ok);
        Assert.Equal(BridgeErrorCodes.UnsupportedFileType, code);
    }

    [Fact]
    public void TryValidateExistingFilePath_MissingFile_ReturnsFileNotFound()
    {
        var missing = Path.Combine(_tempDir, "missing.sqlite");
        var ok = SqlitePathValidator.TryValidateExistingFilePath(missing, out _, out var code, out _);

        Assert.False(ok);
        Assert.Equal(BridgeErrorCodes.FileNotFound, code);
    }

    [Theory]
    [InlineData(@"C:\data\app.sqlite", true)]
    [InlineData(@"C:\data\app.DB", true)]
    [InlineData(@"C:\data\app.sqlite3", true)]
    [InlineData(@"C:\data\app.db3", true)]
    [InlineData(@"C:\data\notes.txt", false)]
    [InlineData(@"C:\data\script.sql", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void IsAllowedDroppedExtension_ValidatesExpectedExtensions(string? path, bool expected)
    {
        Assert.Equal(expected, SqlitePathValidator.IsAllowedDroppedExtension(path));
    }
}
