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
import {
  createMouseEvent,
  createOpenMct,
  renderWhenVisible,
  resetApplicationState,
  spyOnBuiltins
} from 'utils/testing';
import { nextTick } from 'vue';

import { MODE } from './constants.js';
import TablePlugin from './plugin.js';

class MockDataTransfer {
  constructor() {
    this.data = {};
  }
  get types() {
    return Object.keys(this.data);
  }
  setData(format, data) {
    this.data[format] = data;
  }
  getData(format) {
    return this.data[format];
  }
}

describe('the plugin', () => {
  let openmct;
  let tablePlugin;
  let element;
  let child;
  let historicalTelemetryProvider;
  let originalRouterPath;
  let unlistenConfigMutation;

  beforeEach((done) => {
    openmct = createOpenMct();

    // Table Plugin is actually installed by default, but because installing it
    // again is harmless it is left here as an example for non-default plugins.
    tablePlugin = new TablePlugin();
    openmct.install(tablePlugin);

    historicalTelemetryProvider = {
      request: () => {
        return Promise.resolve([]);
      }
    };
    spyOn(openmct.telemetry, 'findRequestProvider').and.returnValue(historicalTelemetryProvider);

    element = document.createElement('div');
    child = document.createElement('div');
    element.appendChild(child);

    openmct.time.timeSystem('utc', {
      start: 0,
      end: 4
    });

    openmct.types.addType('test-object', {
      creatable: true
    });

    spyOnBuiltins(['requestAnimationFrame']);
    window.requestAnimationFrame.and.callFake((callBack) => {
      callBack();
    });

    originalRouterPath = openmct.router.path;

    openmct.on('start', done);
    openmct.startHeadless();
  });

  afterEach(() => {
    openmct.time.timeSystem('utc', {
      start: 0,
      end: 1
    });

    if (unlistenConfigMutation) {
      unlistenConfigMutation();
    }

    return resetApplicationState(openmct);
  });

  describe('defines a table object', function () {
    it('that is creatable', () => {
      let tableType = openmct.types.get('table');
      expect(tableType.definition.creatable).toBe(true);
    });
  });

  it('provides a table view for objects with telemetry', () => {
    const testTelemetryObject = {
      id: 'test-object',
      type: 'test-object',
      telemetry: {
        values: [
          {
            key: 'some-key'
          }
        ]
      }
    };

    const applicableViews = openmct.objectViews.get(testTelemetryObject, []);
    let tableView = applicableViews.find((viewProvider) => viewProvider.key === 'table');
    expect(tableView).toBeDefined();
  });

  describe('The table view', () => {
    let testTelemetryObject;
    let applicableViews;
    let tableViewProvider;
    let tableView;
    let tableInstance;
    let mockClock;
    let telemetryCallback;

    beforeEach(async () => {
      openmct.time.timeSystem('utc', {
        start: 0,
        end: 10
      });

      mockClock = jasmine.createSpyObj('clock', ['on', 'off', 'currentValue']);
      mockClock.key = 'mockClock';
      mockClock.currentValue.and.returnValue(1);

      openmct.time.addClock(mockClock);
      openmct.time.clock('mockClock', {
        start: 0,
        end: 10
      });

      testTelemetryObject = {
        identifier: {
          namespace: '',
          key: 'test-object'
        },
        type: 'test-object',
        name: 'Test Object',
        telemetry: {
          values: [
            {
              key: 'utc',
              format: 'utc',
              name: 'Time',
              hints: {
                domain: 1
              }
            },
            {
              key: 'some-key',
              name: 'Some attribute',
              hints: {
                range: 1
              }
            },
            {
              key: 'some-other-key',
              name: 'Another attribute',
              hints: {
                range: 2
              }
            }
          ]
        },
        configuration: {
          hiddenColumns: {
            name: false,
            utc: false,
            'some-key': false,
            'some-other-key': false
          },
          persistModeChange: true,
          rowLimit: 50,
          telemetryMode: MODE.PERFORMANCE
        }
      };
      const testTelemetry = [
        {
          utc: 1,
          'some-key': 'some-value 1',
          'some-other-key': 'some-other-value 1'
        },
        {
          utc: 2,
          'some-key': 'some-value 2',
          'some-other-key': 'some-other-value 2'
        },
        {
          utc: 3,
          'some-key': 'some-value 3',
          'some-other-key': 'some-other-value 3'
        }
      ];

      historicalTelemetryProvider.request = () => {
        return Promise.resolve(testTelemetry);
      };

      const realtimeTelemetryProvider = {
        supportsSubscribe: () => true,
        subscribe: (domainObject, passedCallback) => {
          telemetryCallback = passedCallback;
          return Promise.resolve(() => {});
        }
      };

      spyOn(openmct.telemetry, 'findSubscriptionProvider').and.returnValue(
        realtimeTelemetryProvider
      );

      openmct.router.path = [testTelemetryObject];

      applicableViews = openmct.objectViews.get(testTelemetryObject, []);
      tableViewProvider = applicableViews.find((viewProvider) => viewProvider.key === 'table');
      tableView = tableViewProvider.view(testTelemetryObject, [testTelemetryObject]);
      tableView.show(child, true, { renderWhenVisible });

      tableInstance = tableView.getTable();

      await nextTick();
    });

    afterEach(() => {
      openmct.router.path = originalRouterPath;
      openmct.time.setClock('local');
    });

    it('Shows no progress bar initially', () => {
      let progressBar = element.querySelector('.c-progress-bar');

      expect(tableInstance.outstandingRequests).toBe(0);
      expect(progressBar).toBeNull();
    });

    it('Shows a progress bar while making requests', async () => {
      tableInstance.incrementOutstandingRequests();
      await nextTick();

      let progressBar = element.querySelector('.c-progress-bar');

      expect(tableInstance.outstandingRequests).toBe(1);
      expect(progressBar).not.toBeNull();
    });

    it('Renders a row for every telemetry datum returned', async () => {
      let rows = element.querySelectorAll('table.c-telemetry-table__body tr');
      await nextTick();
      expect(rows.length).toBe(3);
    });

    it('Adds a row in place when updating with existing telemetry', async () => {
      let rows = element.querySelectorAll('table.c-telemetry-table__body tr');
      await nextTick();
      expect(rows.length).toBe(3);
      // fire some telemetry
      const newTelemetry = {
        utc: 2,
        'some-key': 'some-value 2',
        'some-other-key': 'spacecraft'
      };
      spyOn(tableInstance.tableRows, 'getInPlaceUpdateIndex').and.returnValue(1);
      spyOn(tableInstance.tableRows, 'updateRowInPlace').and.callThrough();
      telemetryCallback(newTelemetry);

      expect(tableInstance.tableRows.updateRowInPlace.calls.count()).toBeGreaterThan(0);
    });

    it('Renders a column for every item in telemetry metadata', () => {
      let headers = element.querySelectorAll('span.c-telemetry-table__headers__label');
      expect(headers.length).toBe(4);
      expect(headers[0].innerText).toBe('Name');
      expect(headers[1].innerText).toBe('Time');
      expect(headers[2].innerText).toBe('Some attribute');
      expect(headers[3].innerText).toBe('Another attribute');
    });

    it('Supports column reordering via drag and drop', async () => {
      let columns = element.querySelectorAll('tr.c-telemetry-table__headers__labels th');
      let fromColumn = columns[0];
      let toColumn = columns[1];
      let fromColumnText = fromColumn.querySelector(
        'span.c-telemetry-table__headers__label'
      ).innerText;
      let toColumnText = toColumn.querySelector('span.c-telemetry-table__headers__label').innerText;

      let dragStartEvent = createMouseEvent('dragstart');
      let dragOverEvent = createMouseEvent('dragover');
      let dropEvent = createMouseEvent('drop');

      dragStartEvent.dataTransfer =
        dragOverEvent.dataTransfer =
        dropEvent.dataTransfer =
          new MockDataTransfer();

      fromColumn.dispatchEvent(dragStartEvent);
      toColumn.dispatchEvent(dragOverEvent);
      toColumn.dispatchEvent(dropEvent);

      await nextTick();
      columns = element.querySelectorAll('tr.c-telemetry-table__headers__labels th');
      let firstColumn = columns[0];
      let secondColumn = columns[1];
      let firstColumnText = firstColumn.querySelector(
        'span.c-telemetry-table__headers__label'
      ).innerText;
      let secondColumnText = secondColumn.querySelector(
        'span.c-telemetry-table__headers__label'
      ).innerText;
      expect(fromColumnText).not.toEqual(firstColumnText);
      expect(fromColumnText).toEqual(secondColumnText);
      expect(toColumnText).not.toEqual(secondColumnText);
      expect(toColumnText).toEqual(firstColumnText);
    });

    it('displays the correct number of column headers when the configuration is mutated', async () => {
      const tableInstanceConfiguration = tableInstance.domainObject.configuration;
      tableInstanceConfiguration.hiddenColumns['some-key'] = true;
      unlistenConfigMutation = tableInstance.openmct.objects.mutate(
        tableInstance.domainObject,
        'configuration',
        tableInstanceConfiguration
      );

      await nextTick();
      let tableHeaderElements = element.querySelectorAll('.c-telemetry-table__headers__label');
      expect(tableHeaderElements.length).toEqual(3);

      tableInstanceConfiguration.hiddenColumns['some-key'] = false;
      unlistenConfigMutation = tableInstance.openmct.objects.mutate(
        tableInstance.domainObject,
        'configuration',
        tableInstanceConfiguration
      );

      await nextTick();
      tableHeaderElements = element.querySelectorAll('.c-telemetry-table__headers__label');
      expect(tableHeaderElements.length).toEqual(4);
    });

    it('displays the correct number of table cells in a row when the configuration is mutated', async () => {
      const tableInstanceConfiguration = tableInstance.domainObject.configuration;
      tableInstanceConfiguration.hiddenColumns['some-key'] = true;
      unlistenConfigMutation = tableInstance.openmct.objects.mutate(
        tableInstance.domainObject,
        'configuration',
        tableInstanceConfiguration
      );

      await nextTick();
      let tableRowCells = element.querySelectorAll(
        'table.c-telemetry-table__body > tbody > tr:first-child td'
      );
      expect(tableRowCells.length).toEqual(3);

      tableInstanceConfiguration.hiddenColumns['some-key'] = false;
      unlistenConfigMutation = tableInstance.openmct.objects.mutate(
        tableInstance.domainObject,
        'configuration',
        tableInstanceConfiguration
      );

      await nextTick();
      tableRowCells = element.querySelectorAll(
        'table.c-telemetry-table__body > tbody > tr:first-child td'
      );
      expect(tableRowCells.length).toEqual(4);
    });

    it('Pauses the table when a row is marked', async () => {
      let firstRow = element.querySelector('table.c-telemetry-table__body > tbody > tr');
      let clickEvent = createMouseEvent('click');

      // Mark a row
      firstRow.dispatchEvent(clickEvent);

      await nextTick();

      // Verify table is paused
      expect(element.querySelector('div.c-table.is-paused')).not.toBeNull();
    });

    it('Unpauses the table on user bounds change', async () => {
      let firstRow = element.querySelector('table.c-telemetry-table__body > tbody > tr');
      let clickEvent = createMouseEvent('click');

      // Mark a row
      firstRow.dispatchEvent(clickEvent);

      await nextTick();

      // Verify table is paused
      expect(element.querySelector('div.c-table.is-paused')).not.toBeNull();

      const currentBounds = openmct.time.bounds();
      await nextTick();
      const newBounds = {
        start: currentBounds.start,
        end: currentBounds.end - 3
      };

      // Manually change the time bounds
      openmct.time.bounds(newBounds);
      await nextTick();

      // Verify table is no longer paused
      expect(element.querySelector('div.c-table.is-paused')).toBeNull();
    });

    it('Unpauses the table on user bounds change if paused by button', async () => {
      const viewContext = tableView.getViewContext();

      // Pause by button
      viewContext.togglePauseByButton();
      await nextTick();

      // Verify table is paused
      expect(element.querySelector('div.c-table.is-paused')).not.toBeNull();

      const currentBounds = openmct.time.bounds();
      await nextTick();

      const newBounds = {
        start: currentBounds.start,
        end: currentBounds.end - 1
      };
      // Manually change the time bounds
      openmct.time.bounds(newBounds);

      await nextTick();

      // Verify table is no longer paused
      expect(element.querySelector('div.c-table.is-paused')).toBeNull();
    });

    it('Does not unpause the table on tick', async () => {
      const viewContext = tableView.getViewContext();

      // Pause by button
      viewContext.togglePauseByButton();

      await nextTick();

      // Verify table displays the correct number of rows
      let tableRows = element.querySelectorAll('table.c-telemetry-table__body > tbody > tr');
      expect(tableRows.length).toEqual(3);

      // Verify table is paused
      expect(element.querySelector('div.c-table.is-paused')).not.toBeNull();

      // Tick the clock
      openmct.time.tick(1);

      await nextTick();

      // Verify table is still paused
      expect(element.querySelector('div.c-table.is-paused')).not.toBeNull();

      await nextTick();

      // Verify table displays the correct number of rows
      tableRows = element.querySelectorAll('table.c-telemetry-table__body > tbody > tr');
      expect(tableRows.length).toEqual(3);
    });
  });

  describe('The table view with custom rendering options', () => {
    const CUSTOM_VISIBLE_ROW_COUNT = 42;
    const CUSTOM_SCROLL_THROTTLE = 123;
    let customOpenmct;
    let customElement;
    let customChild;
    let testTelemetryObject;
    let tableViewProvider;
    let tableView;

    beforeEach(async () => {
      // Use a dedicated openmct instance/plugin install (rather than reusing the
      // shared outer `openmct`) so installing a second TablePlugin with different
      // options doesn't double-register the 'table' view/type on the same instance.
      customOpenmct = createOpenMct();

      customOpenmct.install(
        new TablePlugin({
          telemetryMode: MODE.PERFORMANCE,
          persistModeChange: true,
          rowLimit: 50,
          visibleRowCount: CUSTOM_VISIBLE_ROW_COUNT,
          scrollThrottle: CUSTOM_SCROLL_THROTTLE
        })
      );

      customOpenmct.telemetry.findRequestProvider = () => historicalTelemetryProvider;
      historicalTelemetryProvider.request = () => Promise.resolve([]);

      customElement = document.createElement('div');
      customChild = document.createElement('div');
      customElement.appendChild(customChild);

      customOpenmct.types.addType('test-object', {
        creatable: true
      });

      await new Promise((resolve) => {
        customOpenmct.on('start', resolve);
        customOpenmct.startHeadless();
      });

      testTelemetryObject = {
        identifier: {
          namespace: '',
          key: 'test-object-custom-options'
        },
        type: 'test-object',
        name: 'Test Object',
        telemetry: {
          values: [
            {
              key: 'utc',
              format: 'utc',
              name: 'Time',
              hints: {
                domain: 1
              }
            }
          ]
        },
        configuration: {
          hiddenColumns: {
            name: false,
            utc: false
          },
          persistModeChange: true,
          rowLimit: 50,
          telemetryMode: MODE.PERFORMANCE
        }
      };

      customOpenmct.router.path = [testTelemetryObject];

      const applicableViews = customOpenmct.objectViews.get(testTelemetryObject, []);
      tableViewProvider = applicableViews.find((viewProvider) => viewProvider.key === 'table');
      tableView = tableViewProvider.view(testTelemetryObject, [testTelemetryObject]);
      tableView.show(customChild, true, { renderWhenVisible });

      await nextTick();
    });

    afterEach(() => {
      return resetApplicationState(customOpenmct);
    });

    it('passes the configured visibleRowCount to the table component', () => {
      const tableComponent = tableView.component.$refs.tableComponent;
      expect(tableComponent.visibleRowCount).toBe(CUSTOM_VISIBLE_ROW_COUNT);
    });

    it('passes the configured scrollThrottle to the table component', () => {
      const tableComponent = tableView.component.$refs.tableComponent;
      expect(tableComponent.scrollThrottle).toBe(CUSTOM_SCROLL_THROTTLE);
    });
  });

  describe('The table view with a partial options override', () => {
    let partialOpenmct;

    beforeEach(async () => {
      // Installing with only one option set should not clobber the rest of the
      // defaults (telemetryMode, persistModeChange, rowLimit, visibleRowCount,
      // scrollThrottle).
      partialOpenmct = createOpenMct();
      partialOpenmct.install(new TablePlugin({ rowLimit: 100 }));

      await new Promise((resolve) => {
        partialOpenmct.on('start', resolve);
        partialOpenmct.startHeadless();
      });
    });

    afterEach(() => {
      return resetApplicationState(partialOpenmct);
    });

    it('retains the other defaults untouched by the override', () => {
      const tableType = partialOpenmct.types.get('table');
      const domainObject = {};
      tableType.definition.initialize(domainObject);

      expect(domainObject.configuration.rowLimit).toBe(100);
      expect(domainObject.configuration.telemetryMode).toBe(MODE.PERFORMANCE);
      expect(domainObject.configuration.persistModeChange).toBe(true);
    });
  });

  describe('The table view with an explicit undefined option override', () => {
    let undefinedOverrideOpenmct;
    let undefinedOverrideElement;
    let undefinedOverrideChild;

    beforeEach(async () => {
      // An explicitly `undefined` override (as opposed to simply omitting the key)
      // should not clobber the corresponding default value.
      undefinedOverrideOpenmct = createOpenMct();
      undefinedOverrideOpenmct.install(new TablePlugin({ visibleRowCount: undefined }));

      undefinedOverrideOpenmct.telemetry.findRequestProvider = () => historicalTelemetryProvider;
      historicalTelemetryProvider.request = () => Promise.resolve([]);

      undefinedOverrideElement = document.createElement('div');
      undefinedOverrideChild = document.createElement('div');
      undefinedOverrideElement.appendChild(undefinedOverrideChild);

      undefinedOverrideOpenmct.types.addType('test-object', {
        creatable: true
      });

      await new Promise((resolve) => {
        undefinedOverrideOpenmct.on('start', resolve);
        undefinedOverrideOpenmct.startHeadless();
      });
    });

    afterEach(() => {
      return resetApplicationState(undefinedOverrideOpenmct);
    });

    it('retains the default visibleRowCount instead of applying undefined', async () => {
      const testTelemetryObject = {
        identifier: {
          namespace: '',
          key: 'test-object-undefined-override'
        },
        type: 'test-object',
        name: 'Test Object',
        telemetry: {
          values: [
            {
              key: 'utc',
              format: 'utc',
              name: 'Time',
              hints: {
                domain: 1
              }
            }
          ]
        },
        configuration: {
          hiddenColumns: {
            name: false,
            utc: false
          },
          persistModeChange: true,
          rowLimit: 50,
          telemetryMode: MODE.PERFORMANCE
        }
      };

      undefinedOverrideOpenmct.router.path = [testTelemetryObject];

      const applicableViews = undefinedOverrideOpenmct.objectViews.get(testTelemetryObject, []);
      const tableViewProvider = applicableViews.find(
        (viewProvider) => viewProvider.key === 'table'
      );
      const tableView = tableViewProvider.view(testTelemetryObject, [testTelemetryObject]);
      tableView.show(undefinedOverrideChild, true, { renderWhenVisible });

      await nextTick();

      const tableComponent = tableView.component.$refs.tableComponent;
      // Matches DEFAULT_OPTIONS.visibleRowCount in plugin.js.
      expect(tableComponent.visibleRowCount).toBe(300);
    });
  });

  describe('The table view updateVisibleRows method', () => {
    const SMALL_VISIBLE_ROW_COUNT = 10;
    const TOTAL_ROWS = 1000;
    const ROW_HEIGHT = 17; // matches ROW_HEIGHT in TableComponent.vue
    let rowsOpenmct;
    let rowsElement;
    let rowsChild;
    let tableComponent;

    beforeEach(async () => {
      // Dedicated openmct instance so installing TablePlugin with a custom,
      // deliberately-too-small visibleRowCount doesn't affect other tests.
      rowsOpenmct = createOpenMct();
      rowsOpenmct.install(new TablePlugin({ visibleRowCount: SMALL_VISIBLE_ROW_COUNT }));

      // Widen time bounds so all synthetic rows (utc 0..TOTAL_ROWS-1) fall
      // within range and aren't filtered out.
      rowsOpenmct.time.timeSystem('utc', {
        start: 0,
        end: TOTAL_ROWS
      });

      const manyTelemetry = [];
      for (let i = 0; i < TOTAL_ROWS; i++) {
        manyTelemetry.push({
          utc: i,
          'some-key': `some-value ${i}`
        });
      }

      rowsOpenmct.telemetry.findRequestProvider = () => ({
        request: () => Promise.resolve(manyTelemetry)
      });

      rowsElement = document.createElement('div');
      rowsChild = document.createElement('div');
      rowsElement.appendChild(rowsChild);

      rowsOpenmct.types.addType('test-object', {
        creatable: true
      });

      await new Promise((resolve) => {
        rowsOpenmct.on('start', resolve);
        rowsOpenmct.startHeadless();
      });

      const testTelemetryObject = {
        identifier: {
          namespace: '',
          key: 'test-object-visible-rows'
        },
        type: 'test-object',
        name: 'Test Object',
        telemetry: {
          values: [
            {
              key: 'utc',
              format: 'utc',
              name: 'Time',
              hints: {
                domain: 1
              }
            },
            {
              key: 'some-key',
              name: 'Some attribute',
              hints: {
                range: 1
              }
            }
          ]
        },
        configuration: {
          hiddenColumns: {
            name: false,
            utc: false,
            'some-key': false
          },
          persistModeChange: true,
          rowLimit: TOTAL_ROWS,
          telemetryMode: MODE.PERFORMANCE
        }
      };

      rowsOpenmct.router.path = [testTelemetryObject];

      const applicableViews = rowsOpenmct.objectViews.get(testTelemetryObject, []);
      const tableViewProvider = applicableViews.find(
        (viewProvider) => viewProvider.key === 'table'
      );
      const tableView = tableViewProvider.view(testTelemetryObject, [testTelemetryObject]);
      tableView.show(rowsChild, true, { renderWhenVisible });

      await nextTick();
      await nextTick();
      await nextTick();

      tableComponent = tableView.component.$refs.tableComponent;

      // The real scrollable element's offsetHeight/scrollTop can't be relied
      // on to reflect a meaningful layout in jsdom, so substitute a plain
      // mock object for the viewport geometry that calculateFirstVisibleRow/
      // calculateLastVisibleRow read from. This puts the viewport at rows
      // [100, 130): scrollTop = 100 * ROW_HEIGHT, visible height = 30 rows.
      // setRowHeight() measures real DOM layout, which is unreliable for a
      // detached test container, so pin rowHeight directly to keep the
      // viewport math (scrollTop / rowHeight) well-defined.
      tableComponent.rowHeight = ROW_HEIGHT;
      // Disable auto-scroll-to-bottom so it doesn't clobber the mocked
      // scrollable's scrollTop (set to Number.MAX_SAFE_INTEGER) the next
      // time rows are added/rerendered.
      tableComponent.autoScroll = false;
      tableComponent.scrollable = {
        scrollTop: 100 * ROW_HEIGHT,
        offsetHeight: 30 * ROW_HEIGHT
      };
    });

    afterEach(() => {
      return resetApplicationState(rowsOpenmct);
    });

    it('renders a window that fully covers the viewport even when visibleRowCount is smaller than the viewport row count', () => {
      expect(tableComponent.visibleRowCount).toBe(SMALL_VISIBLE_ROW_COUNT);

      // updateVisibleRows() no-ops while a previous call is still "in
      // flight" (updatingView truthy); renderWhenVisible in tests runs
      // synchronously but doesn't reset the flag afterward in every path,
      // so clear it here to ensure our call actually executes.
      tableComponent.updatingView = false;
      tableComponent.updateVisibleRows();

      const firstVisible = tableComponent.calculateFirstVisibleRow();
      const lastVisible = tableComponent.calculateLastVisibleRow();

      expect(firstVisible).toBe(100);
      expect(lastVisible).toBe(130);

      const renderedStart = tableComponent.rowOffset;
      const renderedEnd = tableComponent.rowOffset + tableComponent.visibleRows.length;

      // The rendered window must fully cover the viewport - no gap of
      // unrendered rows within [firstVisible, lastVisible).
      expect(renderedStart).toBeLessThanOrEqual(firstVisible);
      expect(renderedEnd).toBeGreaterThanOrEqual(Math.min(lastVisible, TOTAL_ROWS));
    });
  });
});
