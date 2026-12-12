// optional overpass overlay for collect.py. the committed extract uses the
// toronto bbbike pbf, which also carries the full lake ontario shoreline.
[out:json][timeout:180][bbox:43.634045,-79.418356,43.676620,-79.349783];
(
way[highway~"^(primary|secondary|tertiary|residential|unclassified|motorway|cycleway|footway|path|pedestrian)$"];
way[service=parking_aisle];
way[building];
way["building:part"];
way[railway~"^(rail|tram|miniature|preserved)$"];
way[man_made=pier];
way[amenity=parking];
way[leisure~"^(park|garden)$"];
way[landuse=grass];
way[public_transport=platform];
node[entrance](43.651,-79.384,43.6575,-79.377);
node[natural=tree];
);
(._;>;);
out body;
