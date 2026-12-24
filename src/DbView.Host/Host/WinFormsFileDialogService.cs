namespace DbView.Host.Host;

/// <summary>
/// Shows a native Windows <see cref="OpenFileDialog"/> on the WinForms UI thread.
/// </summary>
public sealed class WinFormsFileDialogService : IFileDialogService
{
    private const string SqliteDialogFilter =
        "Bases SQLite (*.sqlite;*.db;*.sqlite3;*.db3)|*.sqlite;*.db;*.sqlite3;*.db3|Todos los archivos (*.*)|*.*";

    private Form? _owner;

    public void AttachOwner(Form owner)
    {
        ArgumentNullException.ThrowIfNull(owner);
        _owner = owner;
    }

    public async Task<string?> PickSqliteFileAsync(CancellationToken cancellationToken)
    {
        var owner = _owner ?? throw new InvalidOperationException("Owner form has not been attached to WinFormsFileDialogService.");

        if (owner.IsDisposed || cancellationToken.IsCancellationRequested)
        {
            return null;
        }

        string? selectedPath = null;
        await owner.InvokeAsync(
            () =>
            {
                if (owner.IsDisposed)
                {
                    return;
                }

                using var dialog = new OpenFileDialog
                {
                    Title = "Abrir archivo SQLite",
                    Filter = SqliteDialogFilter,
                    CheckFileExists = true,
                    CheckPathExists = true,
                    Multiselect = false,
                    RestoreDirectory = true,
                };

                if (dialog.ShowDialog(owner) == DialogResult.OK)
                {
                    selectedPath = dialog.FileName;
                }
            },
            cancellationToken).ConfigureAwait(false);

        return selectedPath;
    }
}
