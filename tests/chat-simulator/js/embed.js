// Loads the chat widget on this page the way a customer's site would: one script tag with data attributes.
// ?key=<widget key> loads it at once (for tests); ?widget=<origin> takes the widget from somewhere else, such as
// the local CDN stand-in.
const $ = id => document.getElementById(id);

function load() {
  const key = $('key').value.trim();
  const api = $('api').value.trim();
  const widget = $('widget').value.trim().replace(/\/$/, '');
  if (document.querySelector('script[data-widget-key]')) { $('status').textContent = 'The widget is already loaded: reload the page to change it.'; return; }
  const script = document.createElement('script');
  script.src = `${widget}/embed/v1/loader.js`;
  script.async = true;
  script.dataset.system = 'default';
  script.dataset.widgetKey = key;
  script.dataset.api = api;
  script.dataset.brand = 'Acme Support';
  document.body.append(script);
  $('snippet').textContent = `<script src="${script.src}"\n  data-system="default"\n  data-widget-key="${key}"\n  data-api="${api}"\n  data-brand="Acme Support" async></script>`;
  $('status').textContent = 'Widget script added.';
  sessionStorage.setItem('chat-sim.key', key);
}

$('load').addEventListener('submit', event => { event.preventDefault(); load(); });
const params = new URLSearchParams(location.search);
$('key').value = params.get('key') ?? sessionStorage.getItem('chat-sim.key') ?? '';
if (params.get('widget')) $('widget').value = params.get('widget');
if (params.get('key')) load();
