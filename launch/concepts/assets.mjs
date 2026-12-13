// inline the compressed model so the showroom opens directly from disk.
export const carAssets = {
  name: "car-assets",
  setup(build) {
    build.onLoad({ filter: /[/\\]vector-gt\.glb$/ }, async ({ path }) => {
      const bytes = await Bun.file(path).bytes();
      const data = Bun.gzipSync(bytes, { level: 6 });
      return {
        contents: 'export default "' + Buffer.from(data).toString("base64") + '";',
        loader: "js",
      };
    });
  },
};
