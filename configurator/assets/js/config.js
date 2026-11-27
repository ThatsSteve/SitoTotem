// Settings of the deployment. Everything a publisher may need to change is here.
export const CONFIG = {
  // Renderings of the exterior. The pictures for every catalogue shade are
  // mirrored in assets/img/renders (both models, six views). Other combinations
  // (metal finish, wheels, carbon, calipers, badge) are asked of the rendering
  // service of the current online configurator. Set remoteRenders to false to
  // serve only the mirrored pictures: the car then changes with the paint alone.
  remoteRenders: true,
  renderBase: 'https://cigs.elferplatz.com/BTOTEM_BG01_',

  // Enquiries. With an endpoint, the form posts JSON to it; without one, it
  // opens the visitor's mail program with the configuration already written.
  enquiryEndpoint: '',
  enquiryEmail: 'info@totemautomobili.com',

  // Configuration codes (server/server.mjs). The address of its API, relative to the page. When it does
  // not answer (a static copy, the local preview) the configurator keeps the long links and the PDF.
  api: 'api',

  site: 'https://www.totemautomobili.com',
  // Where the configurator is published (e.g. 'https://configurator.totemautomobili.com/'): the links written
  // in the PDF start from here. Empty: the address of the page, unless it is a local one (then the code only).
  publicBase: '',
};
