export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = "playthe6ix.com";
    url.port = "";
    return Response.redirect(url.href, 308);
  },
};
