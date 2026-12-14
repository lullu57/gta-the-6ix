// these slugs are shared by the hub, account redirects, assets and activity reports.
export const regions = {
  "new-york": { name: "New York", id: "nyc", build: "midtown-drive" },
  "san-francisco": { name: "San Francisco", id: "sf", build: "sf-drive" },
  dubai: { name: "Dubai", id: "dubai", build: "dubai-drive" },
  beirut: { name: "Beirut", id: "beirut", build: "beirut-drive" },
  calgary: { name: "Calgary", id: "calgary", build: "calgary-drive" },
};
export const worldPages = new Map(Object.keys(regions).map(slug => ["/worlds/" + slug + "/", slug]));
