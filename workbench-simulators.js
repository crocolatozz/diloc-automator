(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeInlineScriptEnd(code) {
    return String(code || '').replace(/<\/script/gi, '<\\/script');
  }

  function normalizeFolder(folder) {
    return String(folder || 'diloc-automator').replace(/^\/+|\/+$/g, '');
  }

  function isPassThroughUrl(rawUrl) {
    const val = String(rawUrl || '').trim();
    if (!val) return true;
    if (val.startsWith('#')) return true;
    if (val.startsWith('//')) return true;
    return /^(?:data:|blob:|mailto:|tel:|javascript:|about:|http:|https:)/i.test(val);
  }

  function resolveExtAssetUrl(rawUrl, folder, rootHref) {
    const val = String(rawUrl || '').trim();
    if (!val || isPassThroughUrl(val)) {
      return rawUrl;
    }

    const cleanFolder = normalizeFolder(folder);
    const resolvedRoot = rootHref || (typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost:3000/');
    const baseHref = new URL('./' + cleanFolder + '/', resolvedRoot).href;

    let clean = val;
    if (/^chrome-extension:\/\/[^/]+\//i.test(clean)) {
      clean = clean.replace(/^chrome-extension:\/\/[^/]+\//i, '');
    }

    clean = clean.replace(/^\.\//, '').replace(/^\/+/, '');
    if (clean.indexOf(cleanFolder + '/') === 0) {
      clean = clean.slice(cleanFolder.length + 1);
    }

    try {
      return new URL(clean, baseHref).href;
    } catch (err) {
      return rawUrl;
    }
  }

  function rewriteAttrInTag(tagStr, attrName, folder, rootHref) {
    const attrRegex = new RegExp('(\\b' + attrName + '\\s*=\\s*)(["\'])([^"\']*)\\2', 'gi');
    return tagStr.replace(attrRegex, function (_, prefix, quote, val) {
      const nextVal = resolveExtAssetUrl(val, folder, rootHref);
      return prefix + quote + nextVal + quote;
    });
  }

  function rewriteStyleCssUrls(cssText, folder, rootHref) {
    return String(cssText || '').replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/gi, function (match, quote, rawUrl) {
      const trimmed = String(rawUrl || '').trim();
      if (!trimmed || isPassThroughUrl(trimmed)) {
        return match;
      }
      const nextUrl = resolveExtAssetUrl(trimmed, folder, rootHref);
      const q = quote || '"';
      return 'url(' + q + nextUrl + q + ')';
    });
  }

  function rewriteHtmlOutsideScriptsAndStyles(fragment, folder, rootHref) {
    return String(fragment || '').replace(/<(link|img|source|video|audio|embed)\b[^>]*>/gi, function (tagStr, tagName) {
      const lowerTag = String(tagName || '').toLowerCase();
      let updated = tagStr;
      if (lowerTag === 'link') {
        updated = rewriteAttrInTag(updated, 'href', folder, rootHref);
      } else {
        updated = rewriteAttrInTag(updated, 'src', folder, rootHref);
        if (lowerTag === 'video') {
          updated = rewriteAttrInTag(updated, 'poster', folder, rootHref);
        }
      }
      return updated;
    });
  }

  function rewriteExtensionAssetHtml(rawHtml, folder, rootHref) {
    const cleanFolder = normalizeFolder(folder);
    const html = String(rawHtml || '');
    const tokenRegex = /(<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>)/gi;

    let result = '';
    let lastIndex = 0;
    let match;

    while ((match = tokenRegex.exec(html)) !== null) {
      if (match.index > lastIndex) {
        result += rewriteHtmlOutsideScriptsAndStyles(html.slice(lastIndex, match.index), cleanFolder, rootHref);
      }
      const block = match[0];
      if (/^<script\b/i.test(block)) {
        const openEnd = block.indexOf('>');
        if (openEnd !== -1) {
          const openTag = rewriteAttrInTag(block.slice(0, openEnd + 1), 'src', cleanFolder, rootHref);
          result += openTag + block.slice(openEnd + 1);
        } else {
          result += block;
        }
      } else {
        const openEnd = block.indexOf('>');
        const closeStart = block.lastIndexOf('</');
        if (openEnd !== -1 && closeStart > openEnd) {
          const openTag = block.slice(0, openEnd + 1);
          const cssBody = rewriteStyleCssUrls(block.slice(openEnd + 1, closeStart), cleanFolder, rootHref);
          const closeTag = block.slice(closeStart);
          result += openTag + cssBody + closeTag;
        } else {
          result += block;
        }
      }
      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < html.length) {
      result += rewriteHtmlOutsideScriptsAndStyles(html.slice(lastIndex), cleanFolder, rootHref);
    }

    return result;
  }

  function buildExtensionShimScript(options) {
    const cleanFolder = normalizeFolder(options.folder);
    const contextType = String(options.contextType || 'popup');
    const extId = String(options.extId || ('mock-ext-' + cleanFolder));
    const rootHref = String(options.rootHref || 'http://localhost:3000/');
    const baseHref = new URL('./' + cleanFolder + '/', rootHref).href;

    const code =
      '(function(){' +
        'var folder=' + JSON.stringify(cleanFolder) + ';' +
        'var ctx=' + JSON.stringify(contextType) + ';' +
        'var extId=' + JSON.stringify(extId) + ';' +
        'var rootHref=' + JSON.stringify(rootHref) + ';' +
        'var baseHref=' + JSON.stringify(baseHref) + ';' +
        'function getWb(){try{return window.parent&&window.parent.__CHROME_WORKBENCH__?window.parent.__CHROME_WORKBENCH__:null;}catch(e){return null;}}' +

        // Safe history methods inside srcdoc
        'try{' +
          'if(window.history){' +
            'var origReplace=window.history.replaceState;' +
            'if(typeof origReplace==="function"){' +
              'window.history.replaceState=function(){try{return origReplace.apply(this,arguments);}catch(err){return undefined;}};' +
            '}' +
            'var origPush=window.history.pushState;' +
            'if(typeof origPush==="function"){' +
              'window.history.pushState=function(){try{return origPush.apply(this,arguments);}catch(err){return undefined;}};' +
            '}' +
          '}' +
        '}catch(e){}' +

        // Chrome MV3 API injection
        'var wb=getWb();' +
        'if(wb&&typeof wb.createChromeApi==="function"){' +
          'window.chrome=wb.createChromeApi(folder,ctx,window);' +
        '}' +

        // window.open bridge to floating Mini Window
        'var origWindowOpen=window.open;' +
        'window.open=function(url,target,features){' +
          'var s=url==null?"":String(url);' +
          'if(!s||s==="about:blank"||/^(?:blob:|data:)/i.test(s)){' +
            'if(typeof origWindowOpen==="function"){try{return origWindowOpen.apply(this,arguments);}catch(e){}}' +
            'return null;' +
          '}' +
          'var host=getWb();' +
          'if(host&&typeof host.openMiniWindow==="function"){' +
            'return host.openMiniWindow(s,{folder:folder,contextType:ctx,features:features||""});' +
          '}' +
          'return null;' +
        '};' +

        // Wrapped fetch with deterministic path normalization & 15s AbortController timeout
        'function normalizeFetchUrl(raw){' +
          'var u=String(raw||"").trim();' +
          'if(!u) return raw;' +
          'if(/^(?:data:|blob:|about:|http:|https:|\\/\\/)/i.test(u)) return u;' +
          'var extPrefix="chrome-extension://"+extId+"/";' +
          'if(u.toLowerCase().indexOf(extPrefix.toLowerCase())===0){' +
            'u=u.slice(extPrefix.length);' +
          '} else if(/^chrome-extension:\\/\\/[^/]+\\//i.test(u)){' +
            'u=u.replace(/^chrome-extension:\\/\\/[^/]+\\//i,"");' +
          '}' +
          'if(u.indexOf("./"+folder+"/")===0){' +
            'return new URL(u.slice(2),rootHref).href;' +
          '}' +
          'if(u.indexOf("/"+folder+"/")===0){' +
            'return new URL(u.slice(1),rootHref).href;' +
          '}' +
          'if(u.indexOf("./")===0){' +
            'return new URL(u.slice(2),baseHref).href;' +
          '}' +
          'if(u.charAt(0)==="/"){' +
            'return new URL(u.slice(1),baseHref).href;' +
          '}' +
          'return new URL(u,baseHref).href;' +
        '}' +

        'var origFetch=window.fetch;' +
        'if(typeof origFetch==="function"){' +
          'window.fetch=function(input,init){' +
            'var nextInput=input;' +
            'if(typeof input==="string"){' +
              'nextInput=normalizeFetchUrl(input);' +
            '} else if(input&&typeof Request!=="undefined"&&input instanceof Request){' +
              'var norm=normalizeFetchUrl(input.url);' +
              'if(norm!==input.url){nextInput=new Request(norm,input);}' +
            '}' +
            'var opts=init?Object.assign({},init):{};' +
            'var timerId=null;' +
            'var controller=null;' +
            'if(!opts.signal&&typeof AbortController!=="undefined"){' +
              'controller=new AbortController();' +
              'opts.signal=controller.signal;' +
              'timerId=setTimeout(function(){try{controller.abort();}catch(e){}},15000);' +
            '}' +
            'var p=origFetch.call(this,nextInput,opts);' +
            'if(timerId!==null&&p&&typeof p.finally==="function"){' +
              'return p.finally(function(){clearTimeout(timerId);});' +
            '}' +
            'return p;' +
          '};' +
        '}' +

        // Capture-phase asset error listener
        'window.addEventListener("error",function(ev){' +
          'var t=ev&&ev.target;' +
          'if(!t||!t.tagName) return;' +
          'var tag=String(t.tagName).toUpperCase();' +
          'if(tag==="SCRIPT"||tag==="LINK"||tag==="IMG"||tag==="SOURCE"||tag==="VIDEO"||tag==="AUDIO"||tag==="EMBED"){' +
            'var src=t.src||t.href||"";' +
            'var host=getWb();' +
            'if(host&&typeof host.logAssetError==="function"){' +
              'host.logAssetError(ctx,tag,src);' +
            '}' +
          '}' +
        '},true);' +

        // File picker guard + relative link navigation
        'document.addEventListener("click",function(e){' +
          'var t=e&&e.target;' +
          'if(!t) return;' +
          'var host=getWb();' +
          'if(host&&typeof host.notifyFilePickerOpening==="function"){' +
            'var fileInput=(t.tagName==="INPUT"&&t.type==="file")?t:null;' +
            'if(!fileInput&&t.closest){' +
              'var lbl=t.closest("label");' +
              'if(lbl){' +
                'var forId=lbl.getAttribute("for");' +
                'if(forId){' +
                  'var linked=document.getElementById(forId);' +
                  'if(linked&&linked.type==="file") fileInput=linked;' +
                '} else if(lbl.querySelector&&lbl.querySelector("input[type=file]")){' +
                  'fileInput=lbl.querySelector("input[type=file]");' +
                '}' +
              '}' +
            '}' +
            'if(fileInput){host.notifyFilePickerOpening(3000);}' +
          '}' +
          'var a=t.closest?t.closest("a[href]"):null;' +
          'if(!a||a.hasAttribute("download")) return;' +
          'var href=a.getAttribute("href")||"";' +
          'if(!href||/^(?:blob:|data:|#)/i.test(href)) return;' +
          'if(host&&typeof host.navigateRelative==="function"&&host.navigateRelative(href)){' +
            'e.preventDefault();' +
          '}' +
        '},true);' +

        // Button listener readiness & anti-recursion WeakSet replay tracker
        'var directClickNodes=new WeakSet();' +
        'var delegatedClickRoots=new WeakSet();' +
        'var replayedButtons=new WeakSet();' +
        'var pendingClickQueue=[];' +
        'var nativeAddEventListener=EventTarget.prototype.addEventListener;' +
        'var nativeHtmlClick=HTMLElement.prototype.click;' +
        'var replayScheduled=false;' +

        'function hasClickHandler(btn){' +
          'if(!btn) return false;' +
          'if(typeof btn.onclick==="function") return true;' +
          'if(directClickNodes.has(btn)) return true;' +
          'var cur=btn;' +
          'while(cur){' +
            'if(delegatedClickRoots.has(cur)) return true;' +
            'cur=cur.parentNode;' +
          '}' +
          'if(delegatedClickRoots.has(document)||delegatedClickRoots.has(window)) return true;' +
          'return false;' +
        '}' +

        'function flushPendingClicks(){' +
          'replayScheduled=false;' +
          'if(pendingClickQueue.length===0) return;' +
          'var remaining=[];' +
          'for(var i=0;i<pendingClickQueue.length;i++){' +
            'var item=pendingClickQueue[i];' +
            'var b=item.btn;' +
            'if(!b||!b.isConnected||b.disabled||replayedButtons.has(b)) continue;' +
            'if(hasClickHandler(b)){' +
              'replayedButtons.add(b);' +
              'try{nativeHtmlClick.call(b);}catch(err){}' +
            '} else if(Date.now()-item.ts<1800){' +
              'remaining.push(item);' +
            '}' +
          '}' +
          'pendingClickQueue=remaining;' +
        '}' +

        'EventTarget.prototype.addEventListener=function(type,listener,options){' +
          'if(type==="click"&&typeof listener==="function"){' +
            'if(this===document||this===window||this===document.documentElement||this===document.body){' +
              'delegatedClickRoots.add(this);' +
            '} else if(this&&this.nodeType===1){' +
              'directClickNodes.add(this);' +
              'if(this.tagName!=="BUTTON"&&this.tagName!=="INPUT"){' +
                'delegatedClickRoots.add(this);' +
              '}' +
            '}' +
            'if(pendingClickQueue.length>0&&!replayScheduled){' +
              'replayScheduled=true;' +
              'Promise.resolve().then(flushPendingClicks);' +
            '}' +
          '}' +
          'return nativeAddEventListener.apply(this,arguments);' +
        '};' +

        'nativeAddEventListener.call(document,"click",function(e){' +
          'var btn=e&&e.target&&e.target.closest?e.target.closest("button,[role=button]"):null;' +
          'if(!btn||!btn.isConnected||btn.disabled||replayedButtons.has(btn)) return;' +
          'if(!hasClickHandler(btn)){' +
            'pendingClickQueue.push({btn:btn,ts:Date.now()});' +
          '}' +
        '},true);' +

        'nativeAddEventListener.call(document,"DOMContentLoaded",function(){' +
          'setTimeout(flushPendingClicks,0);' +
        '});' +
      '})();';

    return escapeInlineScriptEnd(code);
  }

  function buildInjectedExtensionHtml(rawHtml, options) {
    const opts = options || {};
    const cleanFolder = normalizeFolder(opts.folder);
    const rootHref = opts.rootHref || (typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost:3000/');
    const baseHref = new URL('./' + cleanFolder + '/', rootHref).href;

    const shimCode = buildExtensionShimScript({
      folder: cleanFolder,
      contextType: opts.contextType || 'popup',
      extId: opts.extId || ('mock-ext-' + cleanFolder),
      rootHref: rootHref
    });

    let extraHead = '';
    if (Array.isArray(opts.extraHeadScripts)) {
      extraHead = opts.extraHeadScripts
        .map(function (s) { return '<script>' + escapeInlineScriptEnd(s) + '</scr' + 'ipt>'; })
        .join('');
    }

    let extraBody = '';
    if (Array.isArray(opts.extraBodyScripts)) {
      extraBody = opts.extraBodyScripts
        .map(function (s) { return '<script>' + escapeInlineScriptEnd(s) + '</scr' + 'ipt>'; })
        .join('');
    }

    const strippedBase = String(rawHtml || '').replace(/<base\b[^>]*>/gi, '');
    const rewrittenHtml = rewriteExtensionAssetHtml(strippedBase, cleanFolder, rootHref);
    const injectionTags =
      '<base href="' + escapeHtml(baseHref) + '">' +
      '<script>' + shimCode + '</scr' + 'ipt>' +
      extraHead;

    let output;
    if (/<head[^>]*>/i.test(rewrittenHtml)) {
      output = rewrittenHtml.replace(/<head([^>]*)>/i, function (_, attrs) {
        return '<head' + attrs + '>' + injectionTags;
      });
    } else if (/<html[^>]*>/i.test(rewrittenHtml)) {
      output = rewrittenHtml.replace(/<html([^>]*)>/i, function (_, attrs) {
        return '<html' + attrs + '><head>' + injectionTags + '</head>';
      });
    } else {
      output = '<!doctype html><html><head>' + injectionTags + '</head><body>' + rewrittenHtml + '</body></html>';
    }

    if (extraBody) {
      if (/<\/body>/i.test(output)) {
        output = output.replace(/<\/body>/i, extraBody + '</body>');
      } else {
        output += extraBody;
      }
    }

    return output;
  }

  function buildNewTabHtml(options) {
    const opts = options || {};
    const extName = escapeHtml(opts.extName || 'DILOC Automator');
    const extVersion = escapeHtml(opts.extVersion || '2.3.1');

    const navScript = escapeInlineScriptEnd(
      '(function(){' +
        'document.addEventListener("click",function(e){' +
          'var card=e.target&&e.target.closest?e.target.closest("[data-open-url]"):null;' +
          'if(!card) return;' +
          'var url=card.getAttribute("data-open-url");' +
          'if(!url) return;' +
          'try{' +
            'if(window.parent&&window.parent.__CHROME_WORKBENCH__&&typeof window.parent.__CHROME_WORKBENCH__.openTabUrl==="function"){' +
              'window.parent.__CHROME_WORKBENCH__.openTabUrl(url,{inCurrentTab:true});' +
            '}' +
          '}catch(err){}' +
        '});' +
      '})();'
    );

    return (
      '<!doctype html>' +
      '<html lang="id">' +
      '<head>' +
        '<meta charset="UTF-8">' +
        '<title>New Tab</title>' +
        '<style>' +
          '*{box-sizing:border-box;}' +
          'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0f172a;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}' +
          '.nt-wrap{width:100%;max-width:740px;display:flex;flex-direction:column;gap:18px;}' +
          '.nt-hero{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}' +
          '.nt-title{margin:0;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:20px;font-weight:700;letter-spacing:-0.02em;}' +
          '.nt-badge{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:11px;font-weight:600;padding:4px 10px;border-radius:99px;background:rgba(59,130,246,0.16);border:1px solid rgba(96,165,250,0.35);color:#93c5fd;}' +
          '.nt-sub{margin:0;font-size:13px;color:#94a3b8;line-height:1.5;}' +
          '.nt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;}' +
          '.nt-card{text-align:left;padding:14px 15px;border-radius:11px;border:1px solid #283548;background:#161f33;color:#f8fafc;cursor:pointer;display:flex;flex-direction:column;gap:6px;transition:border-color 0.15s ease,background-color 0.15s ease,transform 0.12s ease;}' +
          '.nt-card:hover{border-color:#60a5fa;background:#1c2842;transform:translateY(-1px);}' +
          '.nt-card-tag{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10.5px;font-weight:700;color:#38bdf8;}' +
          '.nt-card-title{font-size:13.5px;font-weight:700;color:#f1f5f9;}' +
          '.nt-card-desc{font-size:11.5px;color:#94a3b8;line-height:1.4;}' +
        '</style>' +
      '</head>' +
      '<body>' +
        '<main class="nt-wrap">' +
          '<div class="nt-hero">' +
            '<h1 class="nt-title">' + extName + ' — Sandbox New Tab</h1>' +
            '<span class="nt-badge">v' + extVersion + '</span>' +
          '</div>' +
          '<p class="nt-sub">Pilih halaman simulator DILOC E-Logsheet atau halaman internal ekstensi di bawah, atau ketik URL langsung di Address Bar.</p>' +
          '<div class="nt-grid">' +
            '<button type="button" class="nt-card" data-open-url="https://diloc.local/elogsheet/160">' +
              '<span class="nt-card-tag">E-LOGSHEET / 160</span>' +
              '<span class="nt-card-title">Simulator Op. Lap 1 (167 Sel)</span>' +
              '<span class="nt-card-desc">Buka grid DILOC 4 baris × 167 kolom dengan proteksi status &amp; autosave.</span>' +
            '</button>' +
            '<button type="button" class="nt-card" data-open-url="https://diloc.local/elogsheet/161">' +
              '<span class="nt-card-tag">E-LOGSHEET / 161</span>' +
              '<span class="nt-card-title">Simulator Op. Lap 2 (51 Sel)</span>' +
              '<span class="nt-card-desc">Buka grid DILOC 4 baris × 51 kolom lengkap dengan kolom CALC &amp; dropdown.</span>' +
            '</button>' +
            '<button type="button" class="nt-card" data-open-url="https://diloc.local/elogsheet/162">' +
              '<span class="nt-card-tag">E-LOGSHEET / 162</span>' +
              '<span class="nt-card-title">Simulator Op. Lap 3 (44 Sel)</span>' +
              '<span class="nt-card-desc">Buka grid DILOC jam 06:00–09:00 dengan sel kondisional kolom #25.</span>' +
            '</button>' +
            '<button type="button" class="nt-card" data-open-url="options.html">' +
              '<span class="nt-card-tag">EXTENSION PAGE</span>' +
              '<span class="nt-card-title">Halaman Options &amp; Preset</span>' +
              '<span class="nt-card-desc">Tinjau tabel parameter, atur centang Randomize, dan Export JSON.</span>' +
            '</button>' +
          '</div>' +
        '</main>' +
        '<script>' + navScript + '</scr' + 'ipt>' +
      '</body>' +
      '</html>'
    );
  }

  function buildTargetDilocHtml(options) {
    const opts = options || {};
    const operatorKey = String(opts.operatorKey || 'operator1');
    const columns = Array.isArray(opts.columns) ? opts.columns : [];
    const cleanFolder = normalizeFolder(opts.folder);
    const rootHref = String(opts.rootHref || (typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost:3000/'));
    const baseHref = new URL('./' + cleanFolder + '/', rootHref).href;
    const selectParamIndices = opts.selectParamIndices || {
      operator1: [7, 8, 21, 78, 145, 147],
      operator2: [25, 36],
      operator3: [2, 16, 26, 30, 42]
    };

    const shimCode = escapeInlineScriptEnd(
      '(function(){' +
        'window.__PMR_SIMULATOR_TOP__=true;' +
        'try{' +
          'if(window.history){' +
            'var r=window.history.replaceState;if(typeof r==="function"){window.history.replaceState=function(){try{return r.apply(this,arguments);}catch(e){}};};' +
            'var p=window.history.pushState;if(typeof p==="function"){window.history.pushState=function(){try{return p.apply(this,arguments);}catch(e){}};};' +
          '}' +
        '}catch(e){}' +
        'if(window.parent&&window.parent.__CHROME_WORKBENCH__){' +
          'window.chrome=window.parent.__CHROME_WORKBENCH__.createChromeApi(' + JSON.stringify(cleanFolder) + ',"target",window);' +
        '}' +
        'window.addEventListener("error",function(ev){' +
          'var t=ev&&ev.target;' +
          'if(!t||!t.tagName) return;' +
          'var tag=String(t.tagName).toUpperCase();' +
          'if(tag==="SCRIPT"||tag==="LINK"||tag==="IMG"){' +
            'try{if(window.parent&&window.parent.__CHROME_WORKBENCH__&&typeof window.parent.__CHROME_WORKBENCH__.logAssetError==="function"){' +
              'window.parent.__CHROME_WORKBENCH__.logAssetError("target",tag,t.src||t.href||"");' +
            '}}catch(e){}' +
          '}' +
        '},true);' +
      '})();'
    );

    const selectSet = new Set(selectParamIndices[operatorKey] || []);
    const displayAfter1Based = operatorKey === 'operator2'
      ? new Set([12, 30])
      : (operatorKey === 'operator3' ? new Set([20]) : new Set());

    const headerParts = [];
    columns.forEach(function (col, idx) {
      const oneBased = idx + 1;
      const isSelectCol = selectSet.has(oneBased);
      const typeChip = isSelectCol ? ' <span class="u">SEL</span>' : '';
      const unitBadge = col.unit && col.unit !== '-' ? ' <span class="u">' + escapeHtml(col.unit) + '</span>' : '';
      headerParts.push(
        '<th title="' + escapeHtml(col.equipment + ' — ' + col.tag + ' (' + col.unit + ')') + '">' +
          '<div class="col-num">#' + oneBased + typeChip + '</div>' +
          '<div class="col-tag">' + escapeHtml(col.tag) + '</div>' +
          '<div class="col-eq">' + escapeHtml(col.equipment) + unitBadge + '</div>' +
        '</th>'
      );
      if (displayAfter1Based.has(oneBased)) {
        headerParts.push(
          '<th class="th-display" title="Kolom Display / Rumus (Non-input)">' +
            '<div class="col-num">CALC</div>' +
            '<div class="col-tag">Display</div>' +
            '<div class="col-eq">Read-only</div>' +
          '</th>'
        );
      }
    });
    const headerCells = headerParts.join('');

    const rowTimeLabels = operatorKey === 'operator3'
      ? ['06:00', '07:00', '08:00', '09:00']
      : ['Jam 01', 'Jam 02', 'Jam 03', 'Jam 04'];

    let rowsHtml = '';
    for (let r = 1; r <= 4; r++) {
      const timeText = rowTimeLabels[r - 1];
      const isFutureRow = (r === 4);
      const isSpecialHourOp3 = (operatorKey === 'operator3') && (timeText === '06:00' || timeText === '14:00' || timeText === '22:00');
      const rowLabelClass = isFutureRow
        ? 'row-label sticky-col col-waktu'
        : 'row-label sticky-col col-waktu active-shift-time';
      const statusSelectAttrs = isFutureRow ? ' disabled title="Jam belum tiba"' : '';
      let tds =
        '<td class="' + rowLabelClass + '">' +
          '<div class="row-time-text">' + escapeHtml(timeText) + '</div>' +
          '<select class="row-status-select"' + statusSelectAttrs + ' aria-label="Status ' + escapeHtml(timeText) + '">' +
            '<option value="normal" selected>Normal</option>' +
            '<option value="no_mixing">Tidak Ada Mixing</option>' +
            '<option value="trouble">Plant Trouble</option>' +
            '<option value="standby">Standby</option>' +
          '</select>' +
        '</td>';

      for (let c = 0; c < columns.length; c++) {
        const oneBased = c + 1;
        const isOp3Inactive25 = (operatorKey === 'operator3' && oneBased === 25 && !isSpecialHourOp3 && !isFutureRow);
        const isLockedCell = isFutureRow || isOp3Inactive25;
        const lockTitle = isFutureRow
          ? ' title="Jam belum tiba"'
          : (isOp3Inactive25 ? ' title="Hanya aktif jam 06:00 / 14:00 / 22:00"' : '');
        const tdAttrs = ' class="data-cell' + (isLockedCell ? ' cell-locked' : '') + (isFutureRow ? ' cell-outside-shift' : '') + '"' + lockTitle;
        const controlAttrs = isLockedCell ? ' disabled' + lockTitle : '';
        const isDefaultSpecialCell = (r === 2 && oneBased === 4 && !isLockedCell);

        if (isDefaultSpecialCell) {
          tds +=
            '<td' + tdAttrs + '>' +
              '<select class="cell-input diloc-cell-input status-select" data-pmr-status-select="true" data-row="' + r + '" data-col="' + oneBased + '" aria-label="' + escapeHtml(timeText + ' ' + columns[c].tag + ' Status') + '">' +
                '<option value="plant_trouble" selected>Plant Trouble</option>' +
                '<option value="plant_shutdown">Plant Shutdown</option>' +
                '<option value="standby_notrunning">Standby / Not Running</option>' +
                '<option value="tidak_ada_mixing">Tidak Ada Mixing</option>' +
                '<option value="maintenance">Maintenance</option>' +
                '<option value="overhaul">Overhaul</option>' +
                '<option value="plant_ta">Plant TA</option>' +
              '</select>' +
            '</td>';
        } else if (selectSet.has(oneBased)) {
          tds +=
            '<td' + tdAttrs + '>' +
              '<select class="cell-input diloc-cell-input"' + controlAttrs + ' data-row="' + r + '" data-col="' + oneBased + '" aria-label="' + escapeHtml(timeText + ' ' + columns[c].tag) + '">' +
                '<option value="">Select...</option>' +
                '<option value="AUTO">AUTO</option>' +
                '<option value="MANUAL">MANUAL</option>' +
                '<option value="ON">ON</option>' +
                '<option value="OFF">OFF</option>' +
                '<option value="RUN">RUN</option>' +
              '</select>' +
            '</td>';
        } else {
          tds +=
            '<td' + tdAttrs + '>' +
              '<input type="text" class="cell-input diloc-cell-input"' + controlAttrs + ' data-row="' + r + '" data-col="' + oneBased + '" autocomplete="off" aria-label="' + escapeHtml(timeText + ' ' + columns[c].tag) + '" />' +
            '</td>';
        }

        if (displayAfter1Based.has(oneBased)) {
          tds += '<td class="display-cell"><span class="disp-val">CALC</span></td>';
        }
      }
      const trClass = isFutureRow ? 'data-row row-outside-shift' : 'data-row';
      rowsHtml += '<tr class="' + trClass + '">' + tds + '</tr>';
    }

    const shortOpLabel = operatorKey.replace(/^operator/i, 'OP ').toUpperCase();
    const opNumMatch = operatorKey.match(/(\d+)/);
    const opNum = opNumMatch ? opNumMatch[1] : '1';
    const dilocHeadingText = 'E-LOGSHEET FIELD - Op. Lap ' + opNum;

    const dilocAutosaveSimScript = escapeInlineScriptEnd(
      '(function(){' +
        'var btn=document.getElementById("diloc-submit-btn");' +
        'var debounceTimer=null;' +
        'var saveTimer=null;' +
        'function triggerAutosave(){' +
          'if(!btn) return;' +
          'clearTimeout(debounceTimer);' +
          'clearTimeout(saveTimer);' +
          'debounceTimer=setTimeout(function(){' +
            'btn.disabled=true;' +
            'btn.textContent="Menyimpan...";' +
            'saveTimer=setTimeout(function(){' +
              'btn.disabled=false;' +
              'btn.textContent="Submit for Approval";' +
            '},450);' +
          '},950);' +
        '}' +
        'document.addEventListener("input",function(e){' +
          'if(e.target&&e.target.classList&&e.target.classList.contains("diloc-cell-input")){triggerAutosave();}' +
        '},true);' +
        'document.addEventListener("change",function(e){' +
          'if(e.target&&e.target.classList&&e.target.classList.contains("diloc-cell-input")){triggerAutosave();}' +
        '},true);' +
        'document.addEventListener("contextmenu",function(e){' +
          'var td=e.target&&e.target.closest?e.target.closest("td.data-cell"):null;' +
          'if(!td||td.classList.contains("cell-locked")) return;' +
          'var cur=td.querySelector(".diloc-cell-input");' +
          'if(!cur||cur.disabled) return;' +
          'e.preventDefault();' +
          'if(cur.dataset&&cur.dataset.pmrStatusSelect==="true"){' +
            'var restored=document.createElement("input");' +
            'restored.type="text";' +
            'restored.className="cell-input diloc-cell-input";' +
            'restored.autocomplete="off";' +
            'if(cur.dataset.row) restored.dataset.row=cur.dataset.row;' +
            'if(cur.dataset.col) restored.dataset.col=cur.dataset.col;' +
            'td.replaceChildren(restored);' +
          '} else {' +
            'var sel=document.createElement("select");' +
            'sel.className="cell-input diloc-cell-input status-select";' +
            'sel.dataset.pmrStatusSelect="true";' +
            'if(cur.dataset&&cur.dataset.row) sel.dataset.row=cur.dataset.row;' +
            'if(cur.dataset&&cur.dataset.col) sel.dataset.col=cur.dataset.col;' +
            'sel.innerHTML="<option value=\\"plant_trouble\\" selected>Plant Trouble</option><option value=\\"plant_shutdown\\">Plant Shutdown</option><option value=\\"standby_notrunning\\">Standby / Not Running</option><option value=\\"tidak_ada_mixing\\">Tidak Ada Mixing</option><option value=\\"maintenance\\">Maintenance</option><option value=\\"overhaul\\">Overhaul</option><option value=\\"plant_ta\\">Plant TA</option>";' +
            'td.replaceChildren(sel);' +
          '}' +
        '},false);' +
      '})();'
    );

    const iconsSrc = resolveExtAssetUrl('icons.js', cleanFolder, rootHref);
    const contentSrc = resolveExtAssetUrl('content.js', cleanFolder, rootHref);

    return (
      '<!doctype html>' +
      '<html lang="id">' +
      '<head>' +
        '<meta charset="UTF-8">' +
        '<base href="' + escapeHtml(baseHref) + '">' +
        '<script>' + shimCode + '</scr' + 'ipt>' +
        '<style>' +
          '*{box-sizing:border-box;}' +
          'body{margin:0;padding:8px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f8fafc;color:#0f172a;font-size:11.5px;}' +
          '.diloc-topbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;padding:4px 8px;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;}' +
          '.diloc-topbar h5.mb-1{margin:0;font-size:12px;font-weight:700;color:#0f172a;letter-spacing:0.01em;}' +
          '.btn.btn-primary.btn-sm{padding:4px 10px;border-radius:5px;border:1px solid #2563eb;background:#2563eb;color:#ffffff;font-size:11px;font-weight:600;cursor:pointer;}' +
          '.btn.btn-primary.btn-sm:disabled{opacity:0.65;cursor:not-allowed;background:#64748b;border-color:#64748b;}' +
          '.grid-wrap{width:100%;overflow:auto;max-height:calc(100vh - 58px);border:1px solid #cbd5e1;border-radius:6px;background:#ffffff;}' +
          'table{border-collapse:collapse;width:max-content;}' +
          'th,td{border:1px solid #cbd5e1;padding:4px 6px;vertical-align:middle;}' +
          'thead th{position:sticky;top:0;z-index:2;background:#f1f5f9;text-align:left;min-width:96px;max-width:130px;}' +
          'thead th.sticky-corner{left:0;z-index:4;background:#0f172a;color:#ffffff;min-width:110px;max-width:110px;text-align:center;}' +
          'td.row-label{position:sticky;left:0;z-index:1;background:#f8fafc;font-weight:700;color:#334155;text-align:center;min-width:110px;border-right:2px solid #94a3b8;white-space:nowrap;}' +
          '.row-time-text{font-size:11px;font-weight:700;line-height:1.2;margin-bottom:2px;}' +
          '.row-status-select{width:96px;height:20px;font-size:10px;border:1px solid #cbd5e1;border-radius:4px;background:#ffffff;color:#334155;padding:0 3px;}' +
          '.row-status-select:disabled{background:#e2e8f0;color:#64748b;}' +
          'td.active-shift-time{background:#ecfdf5;color:#15803d;box-shadow:inset 3px 0 0 #16a34a;}' +
          'td.cell-locked{background:#f1f5f9;}' +
          '.col-num{font-family:ui-monospace,monospace;font-size:10px;color:#64748b;}' +
          '.col-tag{font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
          '.col-eq{font-size:10px;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
          '.u{background:#e2e8f0;color:#1e293b;padding:0 4px;border-radius:3px;font-weight:600;}' +
          '.diloc-cell-input{width:88px;height:28px;padding:0 6px;border:1px solid #cbd5e1;border-radius:4px;font-family:ui-monospace,monospace;font-size:12px;color:#0f172a;background:#ffffff;}' +
          '.diloc-cell-input.status-select{background:#fffbeb;border-color:#f59e0b;color:#92400e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:10.5px;font-weight:600;}' +
          '.diloc-cell-input:disabled{background:#e2e8f0;color:#64748b;cursor:not-allowed;}' +
          '.diloc-cell-input:focus{outline:2px solid #2563eb;border-color:#2563eb;background:#eff6ff;}' +
          '.display-cell{background:#f8fafc;color:#64748b;text-align:center;font-family:ui-monospace,monospace;font-size:10px;}' +
          '.th-display{background:#e2e8f0 !important;min-width:66px !important;}' +
        '</style>' +
      '</head>' +
      '<body>' +
        '<div class="diloc-topbar">' +
          '<h5 class="mb-1">' + escapeHtml(dilocHeadingText) + '</h5>' +
          '<button type="button" id="diloc-submit-btn" class="btn btn-primary btn-sm">Submit for Approval</button>' +
        '</div>' +
        '<div class="grid-wrap">' +
          '<table data-pmr-sandbox="true">' +
            '<thead><tr><th class="sticky-corner">' + escapeHtml(shortOpLabel) + '</th>' + headerCells + '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<script>' + dilocAutosaveSimScript + '</scr' + 'ipt>' +
        '<script src="' + escapeHtml(iconsSrc) + '"></scr' + 'ipt>' +
        '<script src="' + escapeHtml(contentSrc) + '"></scr' + 'ipt>' +
      '</body>' +
      '</html>'
    );
  }

  global.__WORKBENCH_SIMS__ = {
    escapeHtml: escapeHtml,
    escapeInlineScriptEnd: escapeInlineScriptEnd,
    resolveExtAssetUrl: resolveExtAssetUrl,
    rewriteExtensionAssetHtml: rewriteExtensionAssetHtml,
    buildExtensionShimScript: buildExtensionShimScript,
    buildInjectedExtensionHtml: buildInjectedExtensionHtml,
    buildNewTabHtml: buildNewTabHtml,
    buildTargetDilocHtml: buildTargetDilocHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
