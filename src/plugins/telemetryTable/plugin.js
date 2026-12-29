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

import { MODE } from './constants.js';
import TableConfigurationViewProvider from './TableConfigurationViewProvider.js';
import telemetryTableStylesInterceptor from './telemetryTableStylesInterceptor.js';
import getTelemetryTableType from './TelemetryTableType.js';
import TelemetryTableViewProvider from './TelemetryTableViewProvider.js';
import TelemetryTableViewActions from './ViewActions.js';

const DEFAULT_OPTIONS = {
  telemetryMode: MODE.PERFORMANCE,
  persistModeChange: true,
  rowLimit: 50,
  visibleRowCount: 300,
  scrollThrottle: 250
};

/**
 * Installs the Telemetry Table view, which renders telemetry in tabular form. Row
 * rendering is virtualized: only the rows likely to be visible are kept in the DOM, with
 * a buffer of extra rows rendered around the viewport so that fast scrolling doesn't
 * reveal blank gaps before the next render pass catches up.
 *
 * @param {Object} [options] Any option left out falls back to its default below. Passing
 *   `undefined` for an option explicitly is treated the same as omitting it, so it will
 *   not override the default.
 * @param {'performance'|'unlimited'} [options.telemetryMode='performance'] The default
 *   telemetry mode new tables are created with.
 * @param {boolean} [options.persistModeChange=true] Whether a user's choice to change a
 *   table's telemetry mode is persisted to the table's domain object.
 * @param {number} [options.rowLimit=50] The number of rows kept in memory per telemetry
 *   object in performance mode.
 * @param {number} [options.visibleRowCount=300] The size of the virtualized
 *   row-rendering window, i.e. how many rows are kept rendered in the DOM at once (the
 *   visible rows plus a buffer on either side). Raising this value increases the scroll
 *   buffer at the cost of more DOM nodes kept live. The render window is never allowed to
 *   shrink below the number of rows actually visible in the viewport, even if
 *   `visibleRowCount` is configured smaller than that, so an undersized value cannot
 *   itself cause gaps; it only reduces the buffer around the visible rows.
 * @param {number} [options.scrollThrottle=250] The minimum number of milliseconds
 *   between recalculations of the visible-row window in response to scrolling. Values
 *   below 16 (approximately one animation frame) are floored to 16, since throttling
 *   faster than a single frame buys no visible smoothness and only adds recalculation
 *   overhead.
 */
export default function plugin(options = {}) {
  // Merge with defaults (rather than replacing them outright) so a plugin installer
  // can override only what they care about (e.g. `telemetryTable({ rowLimit: 100 })`)
  // without losing the rest of the defaults. Explicit `undefined` overrides (e.g.
  // `telemetryTable({ visibleRowCount: undefined })`) are dropped rather than applied,
  // so they don't clobber the corresponding default value.
  const definedOverrides = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  );
  options = { ...DEFAULT_OPTIONS, ...definedOverrides };

  return function install(openmct) {
    openmct.objectViews.addProvider(new TelemetryTableViewProvider(openmct, options));
    openmct.inspectorViews.addProvider(new TableConfigurationViewProvider(openmct, options));
    openmct.types.addType('table', getTelemetryTableType(options));
    openmct.objects.addGetInterceptor(telemetryTableStylesInterceptor(openmct));
    openmct.composition.addPolicy((parent, child) => {
      if (parent.type === 'table') {
        return Object.prototype.hasOwnProperty.call(child, 'telemetry');
      } else {
        return true;
      }
    });

    TelemetryTableViewActions.forEach((action) => {
      openmct.actions.register(action);
    });
  };
}
