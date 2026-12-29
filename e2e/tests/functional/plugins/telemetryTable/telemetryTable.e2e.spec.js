/*****************************************************************************
 * Open MCT, Copyright (c) 2014-2024, United States Government
 * as represented by the Administrator of the National Aeronautics and Space
 * Administration. All rights reserved.
 *
 * Open MCT is licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0.
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Open MCT includes source code licensed under additional open source
 * licenses. See the Open Source Licenses file (LICENSES.md) included with
 * this source code distribution or the Licensing information page available
 * at runtime from the About dialog for additional information.
 *****************************************************************************/

import fs from 'fs/promises';

import {
  createDomainObjectWithDefaults,
  navigateToObjectWithRealTime,
  setTimeConductorBounds
} from '../../../../appActions.js';
import { expect, test } from '../../../../pluginFixtures.js';

/** Names that should be prefixed with ' in CSV (see sanitizeCsvFormulaInjection). */
const FORMULA_INJECTION_LIKE_OBJECT_NAMES = [
  '=inject-eq',
  '+inject-plus',
  '-inject-minus',
  '@inject-at',
  '\tinject-tab',
  '  =inject-leading-space'
];

/** Names that must appear in CSV without a formula-neutralizing quote prefix. */
const NON_FORMULA_INJECTION_OBJECT_NAMES = [
  'Plain Channel',
  'a=b ratio',
  'plus in middle + value',
  'user@example.com',
  'well-known'
];

test.describe('Telemetry Table', () => {
  let table;
  test.beforeEach(async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    table = await createDomainObjectWithDefaults(page, { type: 'Telemetry Table' });
  });

  test('Limits to 50 rows by default', async ({ page }) => {
    await createDomainObjectWithDefaults(page, {
      type: 'Sine Wave Generator',
      parent: table.uuid
    });
    await navigateToObjectWithRealTime(page, table.url);
    const rows = page.getByLabel('table content').getByLabel('Table Row');
    await expect(rows).toHaveCount(50);
  });

  test('on load, auto scrolls to top for descending, and to bottom for ascending', async ({
    page
  }) => {
    const sineWaveGenerator = await createDomainObjectWithDefaults(page, {
      type: 'Sine Wave Generator',
      parent: table.uuid
    });

    // verify in telemetry table object view
    await navigateToObjectWithRealTime(page, table.url);

    expect(await getScrollPosition(page)).toBe(0);

    // verify in telemetry table view
    await page.goto(sineWaveGenerator.url);
    await page.getByLabel('Open the View Switcher Menu').click();
    await page.getByText('Telemetry Table', { exact: true }).click();

    expect(await getScrollPosition(page)).toBe(0);

    // navigate back to table
    await page.goto(table.url);

    // go into edit mode
    await page.getByLabel('Edit Object').click();

    // change sort direction
    await page.locator('thead div').filter({ hasText: 'Time' }).click();

    // save view
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('listitem', { name: 'Save and Finish Editing' }).click();

    // navigate away and back
    await page.goto(sineWaveGenerator.url);
    await page.goto(table.url);

    // verify scroll position
    expect(await getScrollPosition(page, false)).toBeLessThan(1);
  });

  test('unpauses and filters data when paused by button and user changes bounds', async ({
    page
  }) => {
    test.info().annotations.push({
      type: 'issue',
      description: 'https://github.com/nasa/openmct/issues/5113'
    });

    await page.goto('./', { waitUntil: 'domcontentloaded' });

    await createDomainObjectWithDefaults(page, {
      type: 'Sine Wave Generator',
      parent: table.uuid
    });

    // focus the Telemetry Table
    page.goto(table.url);

    // Click pause button
    const pauseButton = page.locator('button.c-button.icon-pause');
    await pauseButton.click();

    const tableWrapper = page.locator('div.c-table-wrapper');
    await expect(tableWrapper).toHaveClass(/is-paused/);

    // Subtract 5 minutes from the current end bound datetime and set it
    // Bring up the time conductor popup
    let endTimeStamp = await page.getByLabel('End bounds').textContent();
    endTimeStamp = new Date(endTimeStamp);

    endTimeStamp.setUTCMinutes(endTimeStamp.getUTCMinutes() - 5);
    const endDate = endTimeStamp.toISOString().split('T')[0];
    const endTime = endTimeStamp.toISOString().split('T')[1].slice(0, -5);

    await setTimeConductorBounds(page, { endDate, endTime });

    await expect(tableWrapper).not.toHaveClass(/is-paused/);

    // Get the most recent telemetry date
    const latestTelemetryDate = await page
      .getByLabel('table content')
      .getByLabel('utc table cell')
      .last()
      .getAttribute('title');

    // Verify that it is <= our new end bound
    const latestMilliseconds = Date.parse(latestTelemetryDate);
    const endBoundMilliseconds = Date.parse(endTimeStamp);
    expect(latestMilliseconds).toBeLessThanOrEqual(endBoundMilliseconds);
  });

  test('Supports filtering telemetry by regular text search', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });

    await createDomainObjectWithDefaults(page, {
      type: 'Event Message Generator',
      parent: table.uuid
    });

    // focus the Telemetry Table
    await page.goto(table.url);

    await page.getByRole('searchbox', { name: 'message filter input' }).click();
    await page.getByRole('searchbox', { name: 'message filter input' }).fill('Roger');

    let cells = await page.getByRole('cell').getByText(/Roger/).all();
    // ensure we've got more than one cell
    expect(cells.length).toBeGreaterThan(1);
    // ensure the text content of each cell contains the search term
    for (const cell of cells) {
      await expect(cell).toHaveText(/Roger/);
    }

    await page.getByRole('searchbox', { name: 'message filter input' }).click();
    await page.getByRole('searchbox', { name: 'message filter input' }).fill('Dodger');

    cells = await page
      .getByRole('cell')
      .getByText(/Dodger/)
      .all();
    // ensure we've got more than one cell
    expect(cells).toHaveLength(0);
    // ensure the text content of each cell contains the search term
    for (const cell of cells) {
      await expect(cell).not.toHaveText(/Dodger/);
    }

    // Click pause button
    await page.getByLabel('Pause').click();
  });

  test('Supports filtering using Regex', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });

    await createDomainObjectWithDefaults(page, {
      type: 'Event Message Generator',
      parent: table.uuid
    });

    // focus the Telemetry Table
    page.goto(table.url);
    await page.getByRole('searchbox', { name: 'message filter input' }).hover();
    await page
      .getByLabel('Message filter header')
      .getByLabel('Click to enable regex: enter a string with slashes, like this: /regex_exp/')
      .click();
    await page.getByRole('searchbox', { name: 'message filter input' }).click();
    await page.getByRole('searchbox', { name: 'message filter input' }).fill('/[Rr]oger/');

    let cells = await page.getByRole('cell').getByText(/Roger/).all();
    // ensure we've got more than one cell
    expect(cells.length).toBeGreaterThan(1);
    // ensure the text content of each cell contains the search term
    for (const cell of cells) {
      await expect(cell).toHaveText(/Roger/);
    }

    await page.getByRole('searchbox', { name: 'message filter input' }).click();
    await page.getByRole('searchbox', { name: 'message filter input' }).fill('/[Dd]oger/');

    cells = await page
      .getByRole('cell')
      .getByText(/Dodger/)
      .all();
    // ensure we've got more than one cell
    expect(cells).toHaveLength(0);
    // ensure the text content of each cell contains the search term
    for (const cell of cells) {
      await expect(cell).not.toHaveText(/Dodger/);
    }

    // Click pause button
    await page.getByLabel('Pause').click();
  });

  test('CSV export prefixes the Name column for spreadsheet formula-injection patterns', async ({
    page
  }) => {
    for (const name of FORMULA_INJECTION_LIKE_OBJECT_NAMES) {
      await createDomainObjectWithDefaults(page, {
        type: 'Sine Wave Generator',
        name,
        parent: table.uuid
      });
    }

    await navigateToObjectWithRealTime(page, table.url);

    const rows = page.getByLabel('table content').getByLabel('Table Row');
    await expect(rows.first()).toBeVisible();

    await page.getByRole('button', { name: 'SHOW UNLIMITED' }).click();
    await expect(rows.first()).toBeVisible({ timeout: 30000 });

    await page.getByLabel('More actions').click();

    const exportMenuItem = page.getByRole('menuitem', { name: 'Export Table Data' });
    const [download] = await Promise.all([page.waitForEvent('download'), exportMenuItem.click()]);
    const downloadPath = await download.path();
    const csvText = await fs.readFile(downloadPath, 'utf8');

    for (const name of FORMULA_INJECTION_LIKE_OBJECT_NAMES) {
      expect(csvText).toContain(`'${name}`);
    }
  });

  test('CSV export does not prefix the Name column for non-formula-injection object names', async ({
    page
  }) => {
    for (const name of NON_FORMULA_INJECTION_OBJECT_NAMES) {
      await createDomainObjectWithDefaults(page, {
        type: 'Sine Wave Generator',
        name,
        parent: table.uuid
      });
    }

    await navigateToObjectWithRealTime(page, table.url);
    await expect(page.getByLabel('table content').getByLabel('Table Row').first()).toBeVisible();
    await page.getByRole('button', { name: 'SHOW UNLIMITED' }).click();
    await page.getByLabel('More actions').click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Export Table Data' }).click()
    ]);
    const csvText = await fs.readFile(await download.path(), 'utf8');

    for (const name of NON_FORMULA_INJECTION_OBJECT_NAMES) {
      expect(csvText).toContain(name);
      expect(csvText).not.toContain(`'${name}`);
    }
  });

  test('Does not render a blank table when scrolling quickly through many rows', async ({
    page
  }) => {
    test.info().annotations.push({
      type: 'issue',
      description:
        'Virtualized rows are absolutely positioned by row index and are not cleared on ' +
        'scroll; they are only repositioned when the throttled row-window recompute runs. ' +
        'A scroll jump larger than the row buffer leaves stale rows parked outside the ' +
        'current viewport, so the visible scroll position shows mostly or entirely blank ' +
        'until the next recompute. Checking DOM row *count* alone does not catch this: the ' +
        'stale rows are still present, just positioned off-screen. Checking for merely one ' +
        'overlapping row is not enough either: a viewport that is almost entirely blank but ' +
        'for a single stray row at its edge would pass that check.'
    });

    await createDomainObjectWithDefaults(page, {
      type: 'Sine Wave Generator',
      parent: table.uuid
    });

    // 1Hz default data rate over a 30 minute window yields ~1800 historical rows,
    // comfortably more than the virtualized row window (default 300).
    await navigateToObjectWithRealTime(page, table.url);

    const rows = page.getByLabel('table content').getByLabel('Table Row');
    await expect(rows.first()).toBeVisible();

    // Switch to unlimited mode so all historical rows are loaded (not capped at 50).
    await page.getByRole('button', { name: 'SHOW UNLIMITED' }).click();
    await expect(rows.first()).toBeVisible({ timeout: 30000 });

    // Pause real-time data flow so incoming rows don't trigger auto-scroll-to-bottom
    // (which would fight our manual scroll simulation below) or otherwise mutate the
    // row set mid-test.
    await page.getByLabel('Pause').click();

    const tableBodyLocator = page.locator('.c-table__body-w');

    // Wait until all historical rows have loaded (not just the first one) so the
    // scroll simulation below has the full, stable data set to scroll through.
    await expect
      .poll(
        () => {
          return tableBodyLocator.evaluate((el) => el.scrollHeight - el.clientHeight);
        },
        { timeout: 30000 }
      )
      .toBeGreaterThan(10000);

    // Simulate a fast, continuous scroll (trackpad fling / scrollbar drag) as a
    // rapid sequence of scroll steps sized in row-heights, rather than one giant
    // teleport. A single arbitrarily large jump would outrun any finite row
    // buffer regardless of the fix, so it would not distinguish the fix from the
    // regression; a realistic fast scroll advances steadily and should stay
    // within the buffer at the configured throttle interval. While stepping,
    // sample how many rendered rows actually fall within the visible viewport
    // band, and compare that against how many should fit. Rows are absolutely
    // positioned (`top`) and are not removed from the DOM on scroll, so a plain
    // element-count check would not detect stale, off-screen rows, and checking
    // for merely one overlapping row would not catch a viewport that is mostly
    // blank but for a single stray row at its edge.
    const worstCoverageRatio = await tableBodyLocator.evaluate((el) => {
      return new Promise((resolve) => {
        const ROW_HEIGHT = 17;
        // The table's own scroll handler is throttled to once per 100ms. Space
        // steps out well beyond that window so each step reliably produces its
        // own recompute instead of occasionally landing on a throttle boundary
        // and getting coalesced with the next one (which would make the test
        // intermittently flaky under system load, independent of the product
        // behavior being tested).
        //
        // ~40 rows advanced per 250ms tick (~160 rows/sec, ~2700px/sec) is a
        // fast, deliberate scroll -- well clear of an instantaneous teleport,
        // and with comfortable margin under the virtualized row buffer's
        // half-window (150 rows at the default 300-row buffer) even if a
        // recompute cycle is occasionally delayed under system load.
        const rowsPerStep = 40;
        const stepDistance = rowsPerStep * ROW_HEIGHT;
        const stepIntervalMs = 250;
        const maxScrollTop = el.scrollHeight - el.clientHeight;
        // Scroll through a large majority of the content so the simulation
        // covers many buffer re-centerings, not just one.
        const totalSteps = Math.ceil((maxScrollTop * 0.8) / stepDistance);
        // How many rows should be able to fit in the visible band at once.
        // Used as the denominator for a coverage ratio rather than asserting
        // an exact count, since partial rows at the top/bottom edge of the
        // viewport are expected even when fully populated.
        const expectedVisibleRowCount = Math.ceil(el.clientHeight / ROW_HEIGHT);

        let worstRatio = 1;
        let stepsTaken = 0;

        function viewportCoverageRatio() {
          // Use screen-space rects (not offsetTop, whose offsetParent may not be
          // this scroll container) to reliably compare row position to the
          // currently visible band of the scrollable area.
          const viewportRect = el.getBoundingClientRect();

          const rowEls = document.querySelectorAll('.js-telemetry-table__content tbody tr');

          let overlappingCount = 0;
          for (const rowEl of rowEls) {
            const rowRect = rowEl.getBoundingClientRect();

            if (rowRect.bottom > viewportRect.top && rowRect.top < viewportRect.bottom) {
              overlappingCount += 1;
            }
          }

          return Math.min(1, overlappingCount / expectedVisibleRowCount);
        }

        function step() {
          el.scrollTop = Math.min(maxScrollTop, el.scrollTop + stepDistance);
          el.dispatchEvent(new Event('scroll'));

          worstRatio = Math.min(worstRatio, viewportCoverageRatio());

          stepsTaken += 1;

          if (stepsTaken < totalSteps && el.scrollTop < maxScrollTop) {
            setTimeout(step, stepIntervalMs);
          } else {
            resolve(worstRatio);
          }
        }

        step();
      });
    });

    // Allow some slack for a partial row at the viewport's leading/trailing
    // edge, but the viewport should otherwise stay substantially populated
    // throughout the scroll -- not just "not literally zero rows".
    expect(worstCoverageRatio).toBeGreaterThan(0.9);

    // Sanity check: rows are still rendered and visible after the scroll settles.
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThan(0);
  });
});

async function getScrollPosition(page, top = true) {
  const tableBody = page.locator('.c-table__body-w');

  // Wait for the scrollbar to appear
  await tableBody.evaluate((node) => {
    return new Promise((resolve) => {
      function checkScroll() {
        if (node.scrollHeight > node.clientHeight) {
          resolve();
        } else {
          setTimeout(checkScroll, 100);
        }
      }
      checkScroll();
    });
  });

  // make sure there are rows
  const rows = page.getByLabel('table content').getByLabel('Table Row');
  await rows.first().waitFor();

  // Using this to allow for rows to come and go, so we can truly test the scroll position
  // eslint-disable-next-line playwright/no-wait-for-timeout
  await page.waitForTimeout(1000);

  const { scrollTop, clientHeight, scrollHeight } = await tableBody.evaluate((node) => ({
    scrollTop: node.scrollTop,
    clientHeight: node.clientHeight,
    scrollHeight: node.scrollHeight
  }));

  if (top) {
    return scrollTop;
  } else {
    return Math.abs(scrollHeight - (scrollTop + clientHeight));
  }
}
