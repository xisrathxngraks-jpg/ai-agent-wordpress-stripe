/**
 * Works out how many credits one request should cost. All amounts are dollars.
 *
 * For each pack: what is left after Stripe and after the share you want to keep
 * is what the model may cost. Spread over the credits in the pack, that is the
 * budget of one credit. The pack with the smallest budget decides, because
 * somebody will buy exactly that one.
 */
export function plan({ typical, longest, priceIn, priceOut, extra, packs, keep, feePercent, feeFixed }) {
  const cost = ({ input, output }) => (input * priceIn + output * priceOut) / 1e6 + extra;
  const typicalCost = cost(typical);
  const longestCost = Math.max(typicalCost, cost(longest));

  const sold = packs.filter((pack) => pack.price > 0 && pack.credits > 0).map((pack) => {
    const afterStripe = pack.price * (1 - feePercent / 100) - feeFixed;
    return { ...pack, afterStripe, budget: (afterStripe - (pack.price * keep) / 100) / pack.credits };
  });
  if (!sold.length) return { problem: "Add a pack with a price and a number of credits." };
  if (!(typicalCost > 0)) return { problem: "Fill in the tokens and prices of one request." };

  const tightest = sold.reduce((a, b) => (b.budget < a.budget ? b : a));
  if (tightest.budget <= 0) {
    return { problem: `You cannot keep ${keep}% of the $${tightest.price} pack, because Stripe's fee leaves less than that. Raise its price or keep less.` };
  }

  const credits = (dollars) => Math.max(1, Math.ceil(dollars / tightest.budget - 1e-9));
  const charge = credits(typicalCost);
  return {
    typicalCost,
    longestCost,
    charge,
    reserve: Math.max(charge, credits(longestCost)),
    // One credit would pay for several requests, so users lose most of it to rounding.
    coarse: typicalCost / tightest.budget < 0.5,
    packs: sold.map((pack) => {
      const requests = Math.floor(pack.credits / charge);
      const modelCost = requests * typicalCost;
      const profit = pack.afterStripe - modelCost;
      return { ...pack, requests, modelCost, profit, share: (profit / pack.price) * 100 };
    }),
  };
}
