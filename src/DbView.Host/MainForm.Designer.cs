namespace DbView.Host;

partial class MainForm
{
    private System.ComponentModel.IContainer components = null;
    private Microsoft.Web.WebView2.WinForms.WebView2 _webView;

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _shutdownCts.Cancel();
            _shutdownCts.Dispose();
            components?.Dispose();
        }

        base.Dispose(disposing);
    }

    private void InitializeComponent()
    {
        _webView = new Microsoft.Web.WebView2.WinForms.WebView2();
        ((System.ComponentModel.ISupportInitialize)_webView).BeginInit();
        SuspendLayout();

        _webView.CreationProperties = null;
        _webView.DefaultBackgroundColor = System.Drawing.Color.FromArgb(15, 17, 21);
        _webView.Dock = System.Windows.Forms.DockStyle.Fill;
        _webView.Location = new System.Drawing.Point(0, 0);
        _webView.Name = "_webView";
        _webView.Size = new System.Drawing.Size(1280, 800);
        _webView.TabIndex = 0;

        AutoScaleDimensions = new System.Drawing.SizeF(96F, 96F);
        AutoScaleMode = System.Windows.Forms.AutoScaleMode.Dpi;
        BackColor = System.Drawing.Color.FromArgb(15, 17, 21);
        ClientSize = new System.Drawing.Size(1280, 800);
        Controls.Add(_webView);
        MinimumSize = new System.Drawing.Size(800, 600);
        Name = "MainForm";
        StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
        Text = "DbView";
        Load += MainForm_Load;
        FormClosing += MainForm_FormClosing;

        ((System.ComponentModel.ISupportInitialize)_webView).EndInit();
        ResumeLayout(false);
    }
}
