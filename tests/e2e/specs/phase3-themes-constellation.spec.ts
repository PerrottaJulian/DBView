import { expect, test, type Page } from '@playwright/test';

function attachConsoleErrorCollector(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  return consoleErrors;
}

async function waitForErLayoutIdle(page: Page, timeout = 15_000): Promise<void> {
  await expect(page.getByText(/Calculando diagrama/i)).toHaveCount(0, { timeout });
}

test.describe('Phase 3 — Offline Fonts, 5 OKLCH Themes, Detail Levels & Constellation', () => {
  test('loads offline IBM Plex Sans & Mono fonts with zero external or CDN requests', async ({
    page,
  }) => {
    const consoleErrors = attachConsoleErrorCollector(page);
    const externalRequests: string[] = [];
    const woff2Responses: Array<{ url: string; status: number }> = [];

    page.on('request', (request) => {
      const rawUrl = request.url();
      if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('about:')) {
        return;
      }
      const parsed = new URL(rawUrl);
      if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
        externalRequests.push(rawUrl);
      }
    });

    page.on('response', (response) => {
      const rawUrl = response.url();
      if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
        const parsed = new URL(rawUrl);
        if (parsed.pathname.toLowerCase().endsWith('.woff2')) {
          woff2Responses.push({ url: rawUrl, status: response.status() });
        }
      }
    });

    await page.goto('/');
    await expect(page.getByRole('button', { name: /^ventas\.sqlite/i })).toBeVisible();

    // Open ventas.sqlite so both UI sans and monospace SQL/telemetry text render and load fonts.
    await page.getByRole('button', { name: /^ventas\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await waitForErLayoutIdle(page);

    const loadedFamilies = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = new Set<string>();
      for (const face of document.fonts) {
        if (face.status === 'loaded') {
          loaded.add(face.family.replace(/^['"]|['"]$/g, ''));
        }
      }
      return Array.from(loaded);
    });

    expect(externalRequests).toEqual([]);
    expect(woff2Responses.length).toBeGreaterThanOrEqual(2);
    for (const fontResponse of woff2Responses) {
      expect(fontResponse.status).toBe(200);
      const host = new URL(fontResponse.url).hostname;
      expect(['127.0.0.1', 'localhost']).toContain(host);
    }
    expect(woff2Responses.some((entry) => entry.url.toLowerCase().includes('ibm-plex-sans'))).toBe(
      true,
    );
    expect(woff2Responses.some((entry) => entry.url.toLowerCase().includes('ibm-plex-mono'))).toBe(
      true,
    );

    expect(loadedFamilies).toContain('IBM Plex Sans');
    expect(loadedFamilies).toContain('IBM Plex Mono');
    expect(consoleErrors).toEqual([]);
  });

  test('switches across all 5 OKLCH themes, verifies swatches, high-contrast tokens, blueprint dual grid and localStorage persistence', async ({
    page,
  }) => {
    const consoleErrors = attachConsoleErrorCollector(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^ventas\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await waitForErLayoutIdle(page);

    const themeSpecs = [
      { id: 'light', label: 'Claro' },
      { id: 'dark', label: 'Oscuro' },
      { id: 'blueprint', label: 'Plano técnico' },
      { id: 'high-contrast', label: 'Alto contraste' },
      { id: 'colorblind', label: 'Daltonismo' },
    ] as const;

    const trigger = page.getByRole('button', { name: /^Tema:/i });
    const initialThemeId = await page.locator('html').getAttribute('data-theme');
    expect(initialThemeId).toBeTruthy();

    // Open ThemePicker and validate all 5 menuitemradio options, swatches and active radio state.
    await trigger.click();
    const menu = page.getByRole('menu', { name: 'Seleccionar tema visual' });
    await expect(menu).toBeVisible();

    const radioItems = menu.getByRole('menuitemradio');
    await expect(radioItems).toHaveCount(5);

    for (let i = 0; i < themeSpecs.length; i += 1) {
      const spec = themeSpecs[i]!;
      const item = radioItems.nth(i);
      await expect(item).toContainText(spec.label);
      await expect(item).toHaveAttribute(
        'aria-checked',
        spec.id === initialThemeId ? 'true' : 'false',
      );

      const swatch = item.locator(`[data-theme="${spec.id}"]`);
      await expect(swatch).toBeVisible();
      const swatchHalves = swatch.locator(':scope > span');
      await expect(swatchHalves).toHaveCount(2);

      const colors = await swatchHalves.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundColor),
      );
      expect(colors[0]).toBeTruthy();
      expect(colors[1]).toBeTruthy();
      expect(colors[0]).not.toBe(colors[1]);
    }

    // Close menu with Escape before cycling systematically through all 5 themes.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    const selectTheme = async (label: string, id: string) => {
      await trigger.click();
      const activeMenu = page.getByRole('menu', { name: 'Seleccionar tema visual' });
      await expect(activeMenu).toBeVisible();
      await activeMenu.getByRole('menuitemradio', { name: new RegExp(label, 'i') }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', id);
      await expect(trigger).toHaveAttribute('aria-label', `Tema: ${label}`);
    };

    // 1. Light & 2. Dark
    await selectTheme('Claro', 'light');
    await selectTheme('Oscuro', 'dark');

    // 3. High Contrast — validate zero floating shadow, 2px default borders and 3px selected border
    await selectTheme('Alto contraste', 'high-contrast');

    const capsule = page.getByTestId('view-control-capsule');
    const erControls = page.getByRole('toolbar', { name: 'Controles del diagrama' });
    const clientesNode = page.locator('[data-testid="er-node"][data-object-id="main.clientes"]');
    const pedidosNode = page.locator('[data-testid="er-node"][data-object-id="main.pedidos"]');

    await expect(capsule).toHaveCSS('box-shadow', 'none');
    await expect(erControls).toHaveCSS('box-shadow', 'none');
    await expect(capsule).toHaveCSS('border-top-width', '2px');
    await expect(erControls).toHaveCSS('border-top-width', '2px');
    await expect(clientesNode).toHaveCSS('border-top-width', '2px');

    await pedidosNode.locator('header').click();
    await expect(pedidosNode).toHaveAttribute('data-selected', 'true');
    await expect(pedidosNode).toHaveCSS('border-top-width', '3px');

    // Clear selection cleanly.
    await page.locator('.react-flow__pane').click({ position: { x: 12, y: 12 } });
    await expect(pedidosNode).toHaveAttribute('data-selected', 'false');

    // 4. Colorblind (Okabe-Ito)
    await selectTheme('Daltonismo', 'colorblind');

    // 5. Blueprint — verify dual minor/major orthogonal grid patterns in React Flow
    await selectTheme('Plano técnico', 'blueprint');

    await expect(page.locator('[data-testid="rf__background"]')).toHaveCount(2);
    await expect(page.locator('pattern[id$="grid-minor"]')).toHaveCount(1);
    await expect(page.locator('pattern[id$="grid-major"]')).toHaveCount(1);
    await expect(page.locator('.react-flow__background-pattern.lines')).toHaveCount(2);

    // Verify active radio checkmark matches blueprint inside popover
    await trigger.click();
    const reopenedMenu = page.getByRole('menu', { name: 'Seleccionar tema visual' });
    await expect(
      reopenedMenu.getByRole('menuitemradio', { name: /Plano técnico/i }),
    ).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');

    // Verify localStorage persistence across full page reload
    const storedTheme = await page.evaluate(() => window.localStorage.getItem('dbview.theme'));
    expect(storedTheme).toBe('blueprint');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'blueprint');
    await expect(page.getByRole('button', { name: 'Tema: Plano técnico' })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('switches ER detail levels (Nombres, Claves, Todo) via capsule and 1/2/3 shortcuts while preserving Phase 2 fixes', async ({
    page,
  }) => {
    const consoleErrors = attachConsoleErrorCollector(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^ventas\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await waitForErLayoutIdle(page);

    const capsule = page.getByTestId('view-control-capsule');
    const namesBtn = capsule.getByRole('button', { name: 'Nombres', exact: true });
    const keysBtn = capsule.getByRole('button', { name: 'Claves', exact: true });
    const allBtn = capsule.getByRole('button', { name: 'Todo', exact: true });

    const pedidosNode = page.locator('[data-testid="er-node"][data-object-id="main.pedidos"]');
    const auditoriaNode = page.locator('[data-testid="er-node"][data-object-id="main.sin_claves"]');
    const resumenViewNode = page.locator(
      '[data-testid="er-node"][data-object-id="main.v_resumen_ventas"]',
    );

    // 1. Switch to Nombres via capsule click
    await namesBtn.click();
    await waitForErLayoutIdle(page);
    await expect(namesBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(pedidosNode.locator('[data-column-name]')).toHaveCount(0);
    await expect(resumenViewNode.getByText('VISTA', { exact: true })).toBeVisible();

    // 2. Switch to Claves via keyboard shortcut '2'
    await page.keyboard.press('2');
    await waitForErLayoutIdle(page);
    await expect(keysBtn).toHaveAttribute('aria-pressed', 'true');

    // pedidos shows only PK/FK/UK rows and omits non-key columns
    await expect(pedidosNode.locator('[data-column-name="id"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name="numero_comprobante"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name="cliente_id"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name="direccion_envio_id"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name="direccion_facturacion_id"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name="vendedor_id"]')).toBeVisible();
    await expect(pedidosNode.locator('[data-column-name]')).toHaveCount(6);
    await expect(pedidosNode.locator('[data-column-name="observaciones"]')).toHaveCount(0);
    await expect(pedidosNode.locator('[data-column-name="subtotal"]')).toHaveCount(0);

    // auditoria_raw & v_resumen_ventas show "Sin claves definidas"
    await expect(auditoriaNode.getByText('Sin claves definidas')).toBeVisible();
    await expect(resumenViewNode.getByText('Sin claves definidas')).toBeVisible();

    // Confirm keyboard shortcut '1' returns to Nombres
    await page.keyboard.press('1');
    await waitForErLayoutIdle(page);
    await expect(namesBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(pedidosNode.locator('[data-column-name]')).toHaveCount(0);

    // 3. Switch to Todo via keyboard shortcut '3'
    await page.keyboard.press('3');
    await waitForErLayoutIdle(page);
    await expect(allBtn).toHaveAttribute('aria-pressed', 'true');

    const expandPedidosBtn = pedidosNode.getByRole('button', { name: /\+ 2 columnas más/i });
    await expect(expandPedidosBtn).toBeVisible();
    await expandPedidosBtn.click();
    await expect(pedidosNode.locator('[data-column-name="observaciones"]')).toBeVisible();

    // Phase 2 fixes intact: pane ::before cursor is 'default', self-loop arc on empleados, FK hover micro-label
    const paneBeforeCursor = await page.evaluate(() => {
      const pane = document.querySelector('.react-flow__pane.draggable');
      return pane ? getComputedStyle(pane, '::before').cursor : null;
    });
    expect(paneBeforeCursor).toBe('default');

    const selfLoopPath = page.locator('[data-testid="er-edge"][data-self-loop="true"]');
    await expect(selfLoopPath).toHaveCount(1);
    const selfLoopD = await selfLoopPath.getAttribute('d');
    expect(selfLoopD).toContain('A 8 8');

    await pedidosNode.locator('[data-column-name="direccion_envio_id"]').hover();
    await expect(page.getByTestId('er-edge-label')).toHaveText('direccion_envio_id → id');
    await page.mouse.move(10, 10);
    await expect(page.getByTestId('er-edge-label')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test('switches ER <-> Constellation, renders halos/sizes/pills/preview card, preserves selection across M and prevents XSS', async ({
    page,
  }) => {
    const consoleErrors = attachConsoleErrorCollector(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^ventas\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await waitForErLayoutIdle(page);

    const capsule = page.getByTestId('view-control-capsule');
    const constellationBtn = capsule.getByRole('button', { name: 'Constelación', exact: true });
    const erBtn = capsule.getByRole('button', { name: 'ER', exact: true });

    // Switch ER -> Constelación via capsule click
    await constellationBtn.click();
    await expect(page.getByTestId('constellation-canvas')).toBeVisible();
    await expect(constellationBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('constellation-telemetry')).toHaveText(
      '6 tablas · 1 vista · 7 rel.',
    );

    // Verify 3 cluster halos (Núcleo: pedidos, Sin relaciones, Vistas)
    const halos = page.getByTestId('constellation-halo');
    await expect(halos).toHaveCount(3);
    const haloTexts = await halos.allTextContents();
    expect(haloTexts.some((text) => /Núcleo:\s*pedidos/i.test(text))).toBe(true);
    expect(haloTexts.some((text) => /Sin relaciones/i.test(text))).toBe(true);
    expect(haloTexts.some((text) => /Vistas/i.test(text))).toBe(true);

    // Verify relative diameters & view kind
    const pedidosStar = page.locator(
      '[data-testid="constellation-node"][data-object-id="main.pedidos"]',
    );
    const auditoriaStar = page.locator(
      '[data-testid="constellation-node"][data-object-id="main.sin_claves"]',
    );
    const resumenStar = page.locator(
      '[data-testid="constellation-node"][data-object-id="main.v_resumen_ventas"]',
    );

    await expect(pedidosStar).toBeVisible();
    await expect(auditoriaStar).toHaveAttribute('data-diameter', '36');
    const pedidosDiameter = Number(await pedidosStar.getAttribute('data-diameter'));
    const auditoriaDiameter = Number(await auditoriaStar.getAttribute('data-diameter'));
    expect(pedidosDiameter).toBeGreaterThan(auditoriaDiameter);
    await expect(resumenStar).toHaveAttribute('data-object-kind', 'view');

    // Detail level Claves ('2') shows compact key/relation pills on Constellation nodes
    await page.keyboard.press('2');
    await expect(page.getByTestId('constellation-key-pill')).toHaveCount(7);
    await expect(pedidosStar.getByTestId('constellation-key-pill')).toContainText('PK');
    await expect(pedidosStar.getByTestId('constellation-key-pill')).toContainText('FK');
    await expect(pedidosStar.getByTestId('constellation-key-pill')).toContainText('rel.');
    await expect(auditoriaStar.getByTestId('constellation-key-pill')).toHaveText('Sin claves');
    await expect(resumenStar.getByTestId('constellation-key-pill')).toContainText(
      'VISTA · Sin claves',
    );
    await expect(page.getByTestId('constellation-preview-card')).toHaveCount(0);

    // Detail level Todo ('3') renders ConstellationPreviewCard on hover with key columns & neighbors
    await page.keyboard.press('3');
    await expect(page.getByTestId('constellation-key-pill')).toHaveCount(0);

    await pedidosStar.hover();
    const previewCard = page.getByTestId('constellation-preview-card');
    await expect(previewCard).toBeVisible();
    await expect(previewCard).toHaveAttribute('data-object-id', 'main.pedidos');
    await expect(previewCard).toContainText('numero_comprobante');
    await expect(previewCard).toContainText('cliente_id');
    await expect(previewCard).toContainText('clientes');
    await expect(previewCard).toContainText('direcciones');
    await expect(previewCard).toContainText('empleados');
    await expect(previewCard).toContainText('detalle_pedido');

    // Selecting pedidos dims unrelated auditoria_raw, activates connected edges, and persists preview
    await pedidosStar.click();
    await expect(pedidosStar).toHaveAttribute('data-selected', 'true');
    await expect(auditoriaStar).toHaveAttribute('data-dimmed', 'true');
    const activeEdges = await page
      .locator('[data-testid="constellation-edge"][data-active="true"]')
      .count();
    expect(activeEdges).toBeGreaterThanOrEqual(4);
    await page.mouse.move(10, 10);
    await expect(previewCard).toBeVisible();

    // Pressing M switches back to ER and preserves pedidos selection
    await page.keyboard.press('M');
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await expect(erBtn).toHaveAttribute('aria-pressed', 'true');
    await waitForErLayoutIdle(page);
    await expect(
      page.locator('[data-testid="er-node"][data-object-id="main.pedidos"]'),
    ).toHaveAttribute('data-selected', 'true');

    // Pressing M again switches back to Constelación still preserving pedidos selection
    await page.keyboard.press('M');
    await expect(page.getByTestId('constellation-canvas')).toBeVisible();
    await expect(pedidosStar).toHaveAttribute('data-selected', 'true');

    // XSS verification with seguridad_xss.sqlite across ER and Constellation PreviewCard (Todo)
    await page.goto('/');
    await page.getByRole('button', { name: /^seguridad_xss\.sqlite/i }).click();
    await expect(page.getByTestId('er-canvas')).toBeVisible();
    await waitForErLayoutIdle(page);

    const maliciousTable = '<img src=x onerror="window.__xssTriggered=true">';
    const maliciousColumn = '<script>window.__xssTriggered=true</script>';

    // Confirm both malicious identifiers render strictly as literal text in ER (Todo)
    await expect(page.getByText(maliciousTable, { exact: true })).toBeVisible();
    await expect(page.getByText(maliciousColumn, { exact: true })).toBeVisible();

    // Switch to Constellation in Todo and select/hover malicious table to trigger PreviewCard
    await page.keyboard.press('M');
    await expect(page.getByTestId('constellation-canvas')).toBeVisible();
    await expect(
      page.getByTestId('view-control-capsule').getByRole('button', { name: 'Todo', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    const maliciousStar = page.locator(
      '[data-testid="constellation-node"][data-object-kind="table"]',
    );
    await expect(maliciousStar).toHaveCount(1);
    await maliciousStar.hover();
    await maliciousStar.click();

    const xssPreviewCard = page.getByTestId('constellation-preview-card');
    await expect(xssPreviewCard).toBeVisible();
    await expect(xssPreviewCard.locator('h3')).toHaveText(maliciousTable);

    // Zero injected <img> or <svg onload> elements and XSS payload never executed
    await expect(page.locator('img')).toHaveCount(0);
    await expect(page.locator('svg[onload]')).toHaveCount(0);
    const xssTriggered = await page.evaluate(
      () => (window as unknown as { __xssTriggered?: boolean }).__xssTriggered,
    );
    expect(xssTriggered).toBeUndefined();

    expect(consoleErrors).toEqual([]);
  });

  test('renders benchmark_100.sqlite in ER Nombres and Constellation with hubs, halos and zoom/fit controls', async ({
    page,
  }) => {
    const consoleErrors = attachConsoleErrorCollector(page);
    await page.goto('/');

    await page.getByRole('button', { name: /^benchmark_100\.sqlite/i }).click();
    await expect(page.getByTestId('er-telemetry')).toHaveText('100 tablas · 10 vistas · 117 rel.');
    await waitForErLayoutIdle(page, 20_000);

    // Switch ER to Nombres via shortcut '1'
    await page.keyboard.press('1');
    await waitForErLayoutIdle(page, 20_000);
    await expect(
      page
        .getByTestId('view-control-capsule')
        .getByRole('button', { name: 'Nombres', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    const firstErNode = page.locator('[data-testid="er-node"]').first();
    await expect(firstErNode).toBeVisible();
    await expect(firstErNode.locator('[data-column-name]')).toHaveCount(0);

    // Switch to Constellation via shortcut 'M'
    const constellationStartedAt = Date.now();
    await page.keyboard.press('M');
    await expect(page.getByTestId('constellation-canvas')).toBeVisible();
    await expect(page.getByTestId('constellation-telemetry')).toHaveText(
      '100 tablas · 10 vistas · 117 rel.',
    );

    const hubNode = page.locator(
      '[data-testid="constellation-node"][data-object-id="main.table_000"]',
    );
    await expect(hubNode).toBeVisible();
    await expect(hubNode).toHaveAttribute('data-hub', 'true');
    await expect(hubNode).toHaveAttribute('data-diameter', '88');

    const haloCount = await page.getByTestId('constellation-halo').count();
    expect(haloCount).toBeGreaterThanOrEqual(5);

    const constellationElapsedMs = Date.now() - constellationStartedAt;
    console.log(
      `E2E 100-table + 10-view Constellation render completed in ${constellationElapsedMs} ms (${haloCount} halos).`,
    );

    // Encuadrar & zoom controls work cleanly
    const zoomReadout = page.getByTestId('constellation-zoom-readout');
    await page.getByRole('button', { name: 'Encuadrar' }).click();
    const zoomBefore = await zoomReadout.textContent();
    await page.getByRole('button', { name: 'Acercar' }).click();
    await expect(zoomReadout).not.toHaveText(zoomBefore ?? '');
    await page.getByRole('button', { name: 'Encuadrar' }).click();

    expect(consoleErrors).toEqual([]);
  });
});
