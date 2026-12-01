/* Toonflow Unraid browser compatibility layer.
 * Loaded before the application bundles. It only fills APIs missing on insecure
 * HTTP origins; native Web Crypto remains untouched whenever it is available.
 */
(function installToonflowUnraidCompat(root) {
  "use strict";
  var report = { secureContext: !!root.isSecureContext, sha256: "native", uuid: "native" };
  var cryptoObject = root.crypto;
  if (!cryptoObject) {
    console.error("[Toonflow Unraid] Web Crypto is unavailable; secure random APIs cannot be polyfilled safely.");
    return;
  }

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  var K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  function sha256(input) {
    var bytes = new Uint8Array(input);
    var bitLength = BigInt(bytes.length) * 8n;
    var total = Math.ceil((bytes.length + 9) / 64) * 64;
    var padded = new Uint8Array(total);
    padded.set(bytes); padded[bytes.length] = 0x80;
    var view = new DataView(padded.buffer);
    view.setUint32(total - 8, Number((bitLength >> 32n) & 0xffffffffn), false);
    view.setUint32(total - 4, Number(bitLength & 0xffffffffn), false);
    var h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    var w = new Uint32Array(64);
    for (var off = 0; off < total; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (var j = 16; j < 64; j++) {
        var x = w[j - 15], y = w[j - 2];
        var s0 = rotr(x,7) ^ rotr(x,18) ^ (x >>> 3);
        var s1 = rotr(y,17) ^ rotr(y,19) ^ (y >>> 10);
        w[j] = (w[j-16] + s0 + w[j-7] + s1) >>> 0;
      }
      var a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],z=h[7];
      for (var t=0;t<64;t++) {
        var S1=rotr(e,6)^rotr(e,11)^rotr(e,25), ch=(e&f)^(~e&g);
        var t1=(z+S1+ch+K[t]+w[t])>>>0;
        var S0=rotr(a,2)^rotr(a,13)^rotr(a,22), maj=(a&b)^(a&c)^(b&c);
        var t2=(S0+maj)>>>0;
        z=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      h[0]=(h[0]+a)>>>0;h[1]=(h[1]+b)>>>0;h[2]=(h[2]+c)>>>0;h[3]=(h[3]+d)>>>0;
      h[4]=(h[4]+e)>>>0;h[5]=(h[5]+f)>>>0;h[6]=(h[6]+g)>>>0;h[7]=(h[7]+z)>>>0;
    }
    var out = new Uint8Array(32);
    for (var n=0;n<8;n++) { out[n*4]=h[n]>>>24;out[n*4+1]=h[n]>>>16;out[n*4+2]=h[n]>>>8;out[n*4+3]=h[n]; }
    return out.buffer;
  }

  if (!cryptoObject.subtle || typeof cryptoObject.subtle.digest !== "function") {
    var fallbackSubtle = Object.freeze({
      digest: function(algorithm, data) {
        var name = typeof algorithm === "string" ? algorithm : algorithm && algorithm.name;
        if (String(name).toUpperCase() !== "SHA-256") return Promise.reject(new DOMException("Only SHA-256 is supported by the Unraid HTTP fallback.", "NotSupportedError"));
        if (!(data instanceof ArrayBuffer) && !ArrayBuffer.isView(data)) return Promise.reject(new TypeError("Expected BufferSource"));
        var bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
        return Promise.resolve(sha256(bytes));
      }
    });
    try {
      Object.defineProperty(cryptoObject, "subtle", { configurable: true, value: fallbackSubtle });
      if (cryptoObject.subtle !== fallbackSubtle) throw new Error("crypto.subtle override was not retained");
      report.sha256 = "fallback";
    } catch (error) {
      console.error("[Toonflow Unraid] Unable to install SHA-256 fallback.", error);
      report.sha256 = "failed";
    }
  }

  if (typeof cryptoObject.randomUUID !== "function" && typeof cryptoObject.getRandomValues === "function") {
    try {
      Object.defineProperty(cryptoObject, "randomUUID", {
        configurable: true,
        value: function randomUUID() {
          var b = cryptoObject.getRandomValues(new Uint8Array(16));
          b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
          var h = Array.from(b, function(v){return v.toString(16).padStart(2,"0");}).join("");
          return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
        }
      });
      report.uuid = "fallback";
    } catch (error) {
      console.error("[Toonflow Unraid] Unable to install randomUUID fallback.", error);
      report.uuid = "failed";
    }
  }

  root.__TOONFLOW_UNRAID_COMPAT__ = Object.freeze(report);
  console.info("[Toonflow Unraid] Compatibility status:", report);
})(globalThis);
