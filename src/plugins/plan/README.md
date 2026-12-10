# Plan view and domain objects
Plans provide a view for a list of activities grouped by categories. Categories are rendered as swimlanes in the Open MCT plan view.

## The Plan Object

An Open MCT plan consists of key-value pairs, where each key is a unique category name (to be rendered as a swimlane), and the value is an array of activities within that category. e.g.

```json
{
    "ExampleCategory1": [ 
        // Zero or more activity objects
    ],
    "ExampleCategory2": [
        // Zero or more activity objects
    ]
}
```

## Activity Objects

Activity objects consist of the following attributes:

| Attribute Name | Description |
| -------------- | ----------- |
| `id` | A unique identifier for this activity. The id must be unique within the namespace of this plan. e.g. `los-001`. |
| `name` | The name of the activity. e.g. `LOS`|
| `description` | A long-form description of the activity. e.g. `Loss of Signal due to DSN handover`|
| `start` | A timestamp in milliseconds since January 1st 1970 UTC e.g. `1767225600000`|
| `end` | A timestamp in milliseconds since January 1st 1970 UTC e.g. `1767225600000`|
| `color` | A background color for the activity. Specified in RGB hex, e.g. `#000000` |
| `textColor` | The color for the activity's label. Specified in RGB hex, e.g. `#FFFFFF` |
| `properties` | A map of key-value pairs containing any additional metadata about the activity. The key is a unique identifier for the property. These metadata are purely informational and have no bearing on the rendering or behavior of the activity in the plan view. By default they will not be shown to the user, unless `displayProperties` is also provided, see below. e.g. `{"watts": 120.5}` |
| `displayProperties` | A map of key-value pairs providing labels for the `properties` defined above. The key is a property path to a value in the `properties` object. The value is a human-readable label for that property. e.g. `{"properties.watts": "Watts"}` |

## Full Example

In this example plan, three categories are defined - "Rover", "Targets", and "Comms" with activities provided for each activity category.

```json
{
  "Rover": [
    {
      "id": "rover-drive-001",
      "name": "Drive to waypoint 1",
      "description": "Drive from the landing site to waypoint 1.",
      "start": 1767225600000,
      "end": 1767229200000,
      "color": "#20B2AA",
      "properties": {
        "watts": 120.5,
        "bits_per_second": 2048
      },
      "displayProperties": {
        "properties.watts": "Watts",
        "properties.bits_per_second": "Bits per second"
      }
    },
    {
      "id": "rover-pano-001",
      "name": "Capture panorama",
      "start": 1767229200000,
      "end": 1767231000000,
      "color": "#9388DE"
    }
  ],
  "Targets": [
    {
      "id": "target-wp1",
      "name": "Waypoint 1",
      "start": 1767229200000,
      "end": 1767229200000,
      "color": "#008000",
      "properties": {
        "latitude": -45.11,
        "longitude": 12.21
      },
      "displayProperties": {
        "properties.latitude": "Latitude",
        "properties.longitude": "Longitude"
      }
    }
  ],
  "Comms": [
    {
      "id": "comm-pass-001",
      "name": "Comm pass",
      "start": 1767222000000,
      "end": 1767232800000,
      "color": "#0076CB"
    }
  ]
}
```

## Publishing a plan in Open MCT

Publishing a plan can be done in one of two ways.

### Creating a Plan Object via the Create Menu

The first method is to create a Plan object via the Open MCT create menu and upload your plan JSON file using the file dialog. This requires the `creatable` property to be set to true when the Plan plugin is installed. eg.         `openmct.install(openmct.plugins.PlanLayout({ creatable: true}));`. Plans are creatable by default in the Open MCT example application launched via `npm start` in this repository.

For example, to publish the example above:

1. Copy and paste the example JSON to a text file with a `.json` extension
2. In Open MCT, open the Create menu and select the Plan object type
3. In the Plan properties dialog, give your plan a name and click on the "Select File" button next to the "Upload Plan" label. Select the `.json` file created previously
4. Click the `Ok` button in the properties dialog to create the Plan object
5. In the Time Conductor, set a Fixed Timespan covering 2025-12-31 23:00 to 2026-01-01 03:00 UTC

### Publishing a Plan Object Directly

If you wish to publish plans programmatically by some external process, plans must be created in a supported persistence store, such as Couch DB, in the format of an Open MCT Domain Object. 
This includes some additional boilerplate around the actual plan itself which identifies the object as an Open MCT plan.

The standard model is as follows: 
```javascript
{
    identifier: {
        namespace: "",
        key: "example-test-plan"
    },
    name:"Example plan object",
    type:"plan",
    location:"ROOT",
    selectFile: {
        body: { /* the plan JSON from the example above */ }
    }
}
```

## A Note About the Activity Rendering Algorithm
The algorithm to render categories and activities on a canvas is as follows:

* Each category gets its own swimlane containing all of that category's activities.
* Swimlanes may be split into multiple rows to accomodate overlapping activities. 
* If an activity's time span (including an outside label) overlaps another activity's, it is drawn on the next row
* Labels for a given activity will be rendered inside the activity if the label fits within that rectangular space.
* Labels that do not fit within an activity's space are rendered outside, to the right of the duration slot. This may cause the activity immediately following it to be rendered on a new row.
