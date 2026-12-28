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
