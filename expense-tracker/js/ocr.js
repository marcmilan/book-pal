// ocr.js — Receipt OCR using Tesseract.js

/**
 * Main entry point. Process an image file and return extracted receipt data.
 * @param {File} imageFile
 * @param {function} onProgress - callback({ pct: 0-100, status: string })
 * @returns {Promise<{ amount: number|null, merchantName: string }>}
 */
async function processReceipt(imageFile, onProgress) {
  onProgress && onProgress({ pct: 5, status: 'Preparing image...' });

  // Resize/convert image for faster OCR
  const processedImage = await prepareImage(imageFile);

  onProgress && onProgress({ pct: 15, status: 'Starting OCR engine...' });

  let text = '';
  try {
    const { createWorker } = Tesseract;
    const worker = await createWorker('eng', 1, {
      logger: m => {
        if (m.status === 'recognizing text' && onProgress) {
          const pct = 15 + Math.floor(m.progress * 75);
          onProgress({ pct, status: `Reading receipt... ${Math.floor(m.progress * 100)}%` });
        }
      },
    });
    const result = await worker.recognize(processedImage);
    text = result.data.text;
    await worker.terminate();
  } catch (err) {
    console.error('Tesseract error:', err);
    throw new Error('OCR engine failed — please enter details manually');
  }

  onProgress && onProgress({ pct: 92, status: 'Parsing results...' });

  const amount = extractTotalAmount(text);
  const merchantName = extractMerchantName(text);

  onProgress && onProgress({ pct: 100, status: 'Done' });

  return { amount, merchantName, rawText: text };
}

/**
 * Resize image to max 1200px wide and convert to JPEG for faster processing.
 */
async function prepareImage(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxWidth = 1200;
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round(height * (maxWidth / width));
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      // Enhance contrast for better OCR
      ctx.filter = 'contrast(1.2) brightness(1.05)';
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.92);
    };
    img.onerror = () => resolve(file); // fallback to original
    img.src = url;
  });
}

/**
 * Extract the total amount from OCR text.
 * Tries progressively looser patterns and falls back to the largest dollar amount.
 */
function extractTotalAmount(text) {
  const lines = text.split('\n');

  // High-confidence total keywords (order matters — more specific first)
  const totalKeywords = [
    /grand\s+total/i,
    /total\s+due/i,
    /amount\s+due/i,
    /balance\s+due/i,
    /total\s+amount/i,
    /^total$/i,
    /\btotal\b/i,
  ];

  // Try each keyword pattern, scanning lines for a matching dollar amount
  for (const keyword of totalKeywords) {
    for (const line of lines) {
      if (keyword.test(line)) {
        // Skip "subtotal" when we have a specific "total" line
        if (/subtotal/i.test(line) && totalKeywords.indexOf(keyword) > 0) continue;
        const amount = parseDollarAmountFromLine(line);
        if (amount !== null) return amount;
      }
    }
  }

  // Fallback: collect ALL dollar amounts in the document and return the largest
  // (which is usually the total on a receipt)
  const amounts = [];
  const dollarRe = /\$\s*([\d,]+\.\d{2})|(?<!\d)([\d,]+\.\d{2})(?!\d)/g;
  let m;
  while ((m = dollarRe.exec(text)) !== null) {
    const raw = (m[1] || m[2]).replace(/,/g, '');
    const val = parseFloat(raw);
    // Sanity-check: receipts are typically $0.01 – $9,999.99
    if (val >= 0.01 && val <= 9999.99) {
      amounts.push(val);
    }
  }
  if (amounts.length > 0) {
    return Math.max(...amounts);
  }

  return null;
}

/**
 * Extract a dollar amount from a single line of text.
 */
function parseDollarAmountFromLine(line) {
  const re = /\$\s*([\d,]+\.?\d{0,2})|([\d,]+\.\d{2})/g;
  let last = null;
  let m;
  while ((m = re.exec(line)) !== null) {
    const raw = (m[1] || m[2]).replace(/,/g, '');
    const val = parseFloat(raw);
    if (val >= 0.01 && val <= 9999.99) last = val;
  }
  return last;
}

/**
 * Extract merchant name from OCR text.
 * Merchant name is usually in the first few lines, often ALL CAPS.
 */
function extractMerchantName(text) {
  const lines = text
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length >= 2);

  const skipPatterns = [
    /^\d+\s+\w+\s+(st|ave|blvd|dr|rd|way|ln|pkwy|hwy)\b/i, // street address
    /\(\d{3}\)\s*\d{3}[- ]\d{4}/,                           // phone (xxx) xxx-xxxx
    /\d{3}[- .]\d{3}[- .]\d{4}/,                            // phone xxx-xxx-xxxx
    /https?:\/\//i,                                           // URL
    /www\./i,
    /^[0-9\s.,$%*#@!]+$/,                                    // only numbers/symbols
    /receipt\s*(#|no)?/i,
    /welcome\s+to/i,
    /thank\s+you/i,
    /open\s+\d/i,                                             // "Open 24 hours"
    /^\d{5}(-\d{4})?$/,                                      // zip code
  ];

  for (const line of lines) {
    if (skipPatterns.some(p => p.test(line))) continue;
    // Clean up stray characters but keep &, ', -, spaces
    const clean = line.replace(/[^a-zA-Z0-9\s&',.()\-]/g, '').trim();
    if (clean.length >= 2) return clean;
  }

  return '';
}
