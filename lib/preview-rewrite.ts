// Penulis ulang respons aplikasi user supaya jalan di bawah prefix /preview/<id>/<port>/<token>.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '[::]']);

export function rewriteLocation(location: string, prefix: string, port: number): string {
  if (location.startsWith('//')) return location;
  if (location.startsWith('/')) return `${prefix}${location}`;
  try {
    const url = new URL(location);
    if (LOCAL_HOSTS.has(url.hostname) && Number(url.port || 80) === port) {
      return `${prefix}${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    // bukan URL absolut, biarkan apa adanya
  }
  return location;
}

export function rewritePreviewCss(css: string, prefix: string): string {
  return css
    .replace(/url\(\s*(["']?)\/(?!\/)/gi, (_m, q: string) => `url(${q}${prefix}/`)
    .replace(/@import\s+(["'])\/(?!\/)/gi, (_m, q: string) => `@import ${q}${prefix}/`);
}

function buildBootstrapScript(prefix: string): string {
  const p = JSON.stringify(prefix).replace(/</g, '\\u003c');
  return (
    '<script>(function(){var P=' +
    p +
    ';function fix(u){try{var x=new URL(String(u),location.href);' +
    "if(x.host===location.host&&x.protocol.indexOf('http')===0&&x.pathname!==P&&x.pathname.indexOf(P+'/')!==0){" +
    'return P+x.pathname+x.search+x.hash;}}catch(e){}return u;}' +
    'if(window.fetch){var f=window.fetch;window.fetch=function(i,o){' +
    "if(typeof i==='string'||(window.URL&&i instanceof URL)){i=fix(i);}" +
    'else if(i&&i.url){var y=fix(i.url);if(y!==i.url){try{i=new Request(y,i);}catch(e){}}}' +
    'return f.call(this,i,o);};}' +
    'var xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){' +
    'var a=Array.prototype.slice.call(arguments);a[1]=fix(u);return xo.apply(this,a);};' +
    'var ES=window.EventSource;if(ES){window.EventSource=function(u,c){return new ES(fix(u),c);};' +
    'window.EventSource.prototype=ES.prototype;}' +
    "['pushState','replaceState'].forEach(function(n){var o=history[n];" +
    'history[n]=function(s,t,u){return o.call(this,s,t,u==null?u:fix(u));};});' +
    '})();</script>'
  );
}

export function rewritePreviewHtml(html: string, prefix: string): string {
  let out = html
    .replace(
      /(\s(?:src|href|action|poster|formaction|data-src|data-href)\s*=\s*)(["'])\/(?!\/)/gi,
      (_m, attr: string, q: string) => `${attr}${q}${prefix}/`
    )
    .replace(/url\(\s*(["']?)\/(?!\/)/gi, (_m, q: string) => `url(${q}${prefix}/`);

  const script = buildBootstrapScript(prefix);
  const afterHead = /<head(\s[^>]*)?>/i;
  const afterHtml = /<html(\s[^>]*)?>/i;
  const afterDoctype = /<!doctype[^>]*>/i;
  if (afterHead.test(out)) {
    out = out.replace(afterHead, (m) => `${m}${script}`);
  } else if (afterHtml.test(out)) {
    out = out.replace(afterHtml, (m) => `${m}${script}`);
  } else if (afterDoctype.test(out)) {
    out = out.replace(afterDoctype, (m) => `${m}${script}`);
  } else {
    out = script + out;
  }
  return out;
}
