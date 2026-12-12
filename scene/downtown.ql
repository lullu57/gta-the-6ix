[out:json][timeout:90][bbox:43.6368,-79.396,43.6594,-79.3688];
(
way[highway~"^(primary|secondary|tertiary|residential|unclassified|primary_link|secondary_link|motorway|cycleway)$"];
way[building];
way["building:part"](43.651,-79.384,43.6575,-79.377);
way[railway=tram];
way[amenity=parking];
way[leisure~"^(park|garden)$"];
way[landuse=grass];
way[public_transport=platform];
way[highway=pedestrian];
way[name~"Eaton Centre"];
node[entrance](43.651,-79.384,43.6575,-79.377);
node[natural=tree];
rel[building];
rel[name~"Eaton Centre"];
);
(._;>;);
out body;
