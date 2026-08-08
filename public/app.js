const $ = (selector) => document.querySelector(selector);
const money = (value) => value === undefined ? "Unavailable" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const escape = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
const encodeProduct = (product) => encodeURIComponent(JSON.stringify(product));
const progress = (message) => { $("#progress").textContent = message; };

function listingCard(item, label) {
  const p = item.listing.product;
  return `<article><p class="tag">${escape(label)}</p><h3>${escape(p.title)}</h3><p>${escape(p.source)} · ${money(p.price)}</p><p>${escape(p.delivery || "Delivery information unavailable")}</p><button class="buy" data-product="${encodeProduct(p)}">Buy now on ${escape(p.source)}</button></article>`;
}

function comparisonRows(listings) {
  return `<h2>Price comparison</h2><table><thead><tr><th>Store</th><th>Price</th><th>Delivery</th><th>Seller</th></tr></thead><tbody>${listings.map(({ product }) => `<tr><td>${escape(product.source)}</td><td>${money(product.price)}</td><td>${escape(product.delivery || "—")}</td><td>${escape(product.seller || "—")}</td></tr>`).join("")}</tbody></table>`;
}

$("#search-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const request = $("#request").value;
  $("#results").innerHTML = "";
  $("#approval").hidden = true;
  progress("Understanding requirements...");
  try {
    setTimeout(() => progress("Searching Amazon..."), 250);
    setTimeout(() => progress("Searching Flipkart..."), 500);
    const response = await fetch("/api/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ request }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The search service returned an error.");
    const listingCount = Object.values(data.search.rawResults).flat().length;
    progress(`Found ${listingCount} listings.`);
    if (data.recommendation.status === "no_match") {
      $("#results").innerHTML = `<p class="notice">${escape(data.recommendation.explanation.join(" "))}</p>`;
      return;
    }
    progress(`Grouped into ${data.search.groups.length} unique products.`);
    const recommendation = data.recommendation;
    const best = recommendation.bestOverall;
    $("#results").innerHTML = `<h2>🏆 BEST OVERALL</h2>${listingCard(best, "Best overall")}${comparisonRows(best.group.listings)}<h2>Other choices</h2>${listingCard(recommendation.cheapest, "💰 Cheapest")}${recommendation.fastestDelivery ? listingCard(recommendation.fastestDelivery, "⚡ Faster delivery") : ""}${recommendation.bestRated ? listingCard(recommendation.bestRated, "🏆 Best rated") : ""}`;
    progress("Recommendations ready.");
  } catch (error) {
    progress(`Search stopped: ${error instanceof Error ? error.message : "Unexpected error"}`);
  }
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest(".buy");
  if (!button) return;
  try {
    const product = JSON.parse(decodeURIComponent(button.dataset.product));
    $("#approval").hidden = true;
    button.disabled = true;
    progress(`Opening ${product.source} Buy Now in Webcmd Chromium...`);
    const response = await fetch("/api/product/buy-now", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Webcmd Chromium could not start billing.");
    progress(result.signInRequired ? `Webcmd Chromium is waiting for you to sign in to ${product.source}.` : `Webcmd Chromium reached ${product.source} billing. Review it there; no order was placed.`);
  } catch (error) {
    progress(`Could not open product page: ${error instanceof Error ? error.message : "Unexpected error"}`);
  } finally {
    button.disabled = false;
  }
});
