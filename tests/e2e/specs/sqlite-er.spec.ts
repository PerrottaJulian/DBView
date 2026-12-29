import { expect, test } from '@playwright/test';

test.describe('SQLite + Diagrama ER (Phase 2)', () => {
  test('opens ventas.sqlite, displays views/warnings, expands columns, highlights FK micro-labels and zooms', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/');

    await expect(page.getByText('Explorá un esquema SQL en segundos')).toBeVisible();
    await expect(page.getByRole('button', { name: /^ventas\.sqlite/i })).toBeVisible();

    await page.getByRole('button', { name: /^ventas\.sqlite/i }).click();

    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await expect(page.getByTestId('er-telemetry')).toHaveText('6 tablas · 1 vista · 7 rel.');
    await expect(page.locator('[data-object-id="main.v_resumen_ventas"]')).toHaveAttribute(
      'data-object-kind',
      'view',
    );
    await expect(page.getByText('VISTA', { exact: true })).toBeVisible();

    // Non-fatal warnings popover
    await page.getByRole('button', { name: /ver 1 advertencia/i }).click();
    await expect(page.getByRole('dialog', { name: 'Advertencias de lectura' })).toBeVisible();
    await expect(page.getByText('BROKEN_VIEW')).toBeVisible();
    await page.keyboard.press('Escape');

    // Expand >12 columns on pedidos
    const pedidosNode = page.locator('[data-object-id="main.pedidos"]');
    await pedidosNode.getByRole('button', { name: /\+ 2 columnas más/i }).click();
    await expect(pedidosNode.getByText('observaciones')).toBeVisible();

    // Hover FK row triggers column-to-column highlight & micro-label
    await pedidosNode.locator('[data-column-name="direccion_envio_id"]').hover();
    await expect(page.getByTestId('er-edge-label')).toHaveText('direccion_envio_id → id');
    await page.mouse.move(0, 0);

    // Selecting a node dims unrelated nodes and activates its connected edges reliably
    await pedidosNode.locator('header').click();
    await expect(pedidosNode).toHaveAttribute('data-selected', 'true');
    await expect(page.locator('[data-object-id="main.sin_claves"]')).toHaveAttribute(
      'data-dimmed',
      'true',
    );
    const activeEdgesAfterPedidos = await page.locator('[data-testid="er-edge"][data-active="true"]').count();
    expect(activeEdgesAfterPedidos).toBeGreaterThanOrEqual(4);

    // Self-loop edge on empleados renders strictly outside right side using arc path
    const selfLoopPath = page.locator('[data-testid="er-edge"][data-self-loop="true"]');
    await expect(selfLoopPath).toHaveCount(1);
    const selfLoopD = await selfLoopPath.getAttribute('d');
    expect(selfLoopD).toContain('A 8 8');

    // Switching selection to clientes reliably highlights clientes' edges (no stuck hover)
    const clientesNode = page.locator('[data-object-id="main.clientes"]');
    await clientesNode.locator('header').click();
    await expect(clientesNode).toHaveAttribute('data-selected', 'true');
    const activeEdgesAfterClientes = await page.locator('[data-testid="er-edge"][data-active="true"]').count();
    expect(activeEdgesAfterClientes).toBeGreaterThanOrEqual(2);

    // Clearing selection via pane click clears all active edges
    await page.locator('.react-flow__pane').click({ position: { x: 12, y: 12 } });
    await expect(page.locator('[data-testid="er-edge"][data-active="true"]')).toHaveCount(0);

    // Hovering an FK row highlights only that edge and clears cleanly when leaving
    await pedidosNode.locator('[data-column-name="direccion_envio_id"]').hover();
    await expect(page.getByTestId('er-edge-label')).toHaveText('direccion_envio_id → id');
    await page.mouse.move(10, 10);
    await expect(page.locator('[data-testid="er-edge"][data-active="true"]')).toHaveCount(0);

    // Zoom controls & fit view
    const readout = page.getByTestId('er-zoom-readout');
    const beforeZoom = await readout.textContent();
    await page.getByRole('button', { name: 'Acercar' }).click();
    await expect(readout).not.toHaveText(beforeZoom ?? '');
    await page.getByRole('button', { name: 'Encuadrar' }).click();

    expect(consoleErrors).toEqual([]);
  });

  test('removes recent entry and recovers cleanly from corrupt database error', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /quitar seguridad_xss\.sqlite de recientes/i }).click();
    await expect(page.getByRole('button', { name: /^seguridad_xss\.sqlite/i })).toHaveCount(0);

    await page.getByRole('button', { name: /^corrupto\.sqlite/i }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByText(/INVALID_DATABASE_FILE/)).toBeVisible();

    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Explorá un esquema SQL en segundos')).toBeVisible();
  });

  test('renders malicious SQL identifiers strictly as literal text without executing XSS', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /^seguridad_xss\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await expect(
      page.getByText('<img src=x onerror="window.__xssTriggered=true">'),
    ).toBeVisible();
    await expect(page.getByText('<script>window.__xssTriggered=true</script>')).toBeVisible();

    const triggered = await page.evaluate(
      () => (window as unknown as { __xssTriggered?: boolean }).__xssTriggered,
    );
    expect(triggered).toBeUndefined();
    await expect(page.locator('img')).toHaveCount(0);
  });

  test('lays out and renders 100 tables + 10 views via ELK Web Worker without errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/');
    const startedAt = Date.now();
    await page.getByRole('button', { name: /^benchmark_100\.sqlite/i }).click();

    await expect(page.getByTestId('er-telemetry')).toHaveText('100 tablas · 10 vistas · 117 rel.');
    // Wait until ELK layout overlay disappears
    await expect(page.getByText(/Calculando diagrama/i)).toHaveCount(0, { timeout: 20_000 });
    const elapsedMs = Date.now() - startedAt;
    console.log(`E2E 100-table + 10-view ELK layout + render completed in ${elapsedMs} ms.`);

    await expect(page.getByRole('button', { name: 'Encuadrar' })).toBeVisible();
    await page.getByRole('button', { name: 'Encuadrar' }).click();

    const renderedNodes = await page.locator('[data-testid="er-node"]').count();
    expect(renderedNodes).toBeGreaterThan(0);

    // Verify ELK wrapping produces a balanced multi-row layout instead of one horizontal row
    const bounds = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('.react-flow__node'));
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        minX = Math.min(minX, rect.left);
        maxX = Math.max(maxX, rect.right);
        minY = Math.min(minY, rect.top);
        maxY = Math.max(maxY, rect.bottom);
      }
      return {
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
        distinctRows: new Set(nodes.map((el) => Math.round(el.getBoundingClientRect().top / 80))).size,
      };
    });
    console.log(`100-table layout bounds: ${Math.round(bounds.width)}x${Math.round(bounds.height)}, rows=${bounds.distinctRows}`);
    expect(bounds.distinctRows).toBeGreaterThan(2);

    expect(consoleErrors).toEqual([]);
  });
});
