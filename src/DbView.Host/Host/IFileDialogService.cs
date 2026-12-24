namespace DbView.Host.Host;

/// <summary>
/// Abstraction over native OS file picker dialogs so bridge handlers remain unit-testable.
/// </summary>
public interface IFileDialogService
{
    Task<string?> PickSqliteFileAsync(CancellationToken cancellationToken);
}
