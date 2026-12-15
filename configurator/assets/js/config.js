// Settings of the deployment. Everything a publisher may need to change is here.
export const CONFIG = {
  // Renderings of the exterior. The pictures for every catalogue shade are
  // mirrored in assets/img/renders (both models, six views). Other combinations
  // (metal finish, wheels, carbon, calipers, badge) are asked of the rendering
  // service of the current online configurator. Set remoteRenders to false to
  // serve only the mirrored pictures: the car then changes with the paint alone.
  remoteRenders: true,
  renderBase: 'https://cigs.elferplatz.com/BTOTEM_BG01_',
  // Hosted with server/server.mjs, the same pictures are asked of the server, which keeps a copy of each one
  // the first time and from then on answers at once, for every visitor (owner, 7 Dec 2026: choices felt slow).
  // Used only when the server answers /api/health; a static copy keeps asking the service directly.
  renderCache: 'renders/BTOTEM_BG01_',

  // Enquiries. With an endpoint, the form posts JSON to it; without one, it
  // opens the visitor's mail program with the configuration already written.
  enquiryEndpoint: '',
  enquiryEmail: 'info@totemautomobili.com',

  // Configuration codes (server/server.mjs). The address of its API, relative to the page. When it does
  // not answer (a static copy, the local preview) the configurator keeps the long links and the PDF.
  api: 'api',

  site: 'https://www.totemautomobili.com',
  // "Back to the website" in the header (15 Dec 2026). Empty: worked out by itself, the page of the site the visitor
  // came from, else the home of the site ('../' while the configurator lives in a folder of the site, `site` when it
  // is on a domain of its own, e.g. configurator.<domain>). Set a full address here to force it.
  back: '',
  // Where the configurator is published (e.g. 'https://configurator.totemautomobili.com/'): the links written
  // in the PDF start from here. Empty: the address of the page, unless it is a local one (then the code only).
  publicBase: '',
};
