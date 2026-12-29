"use client";

/**
 * How money moves, in plain sight: claim, swap, lock, earn back,
 * refund, and where unpassed shares route. Test money is fake.
 */
export default function MoneyMoves({ charityIsPlaceholder }: { charityIsPlaceholder?: boolean }) {
  return (
    <section className="moneymoves" aria-label="How money moves">
      <h4>How money moves</h4>
      <ol>
        <li><b>Claim test funds.</b> Your wallet starts empty. Each claim on the wallet page adds about 10.5 test SUI, about $5 worth, on top of your balance. Claim as often as you like, there is no cap. Test money is fake, it has no real value.</li>
        <li><b>Swap on DeepBook.</b> When you lock a pledge, test SUI is swapped to DBUSDC test dollars on the DeepBook test pool, quote first. If the pool cannot fill it, nothing is taken and you are told plainly.</li>
        <li><b>Your pledge locks.</b> The full amount locks in the pledge contract and splits into equal shares, one per checkpoint, rounding remainder in the last share. Nobody can move it early, not even us.</li>
        <li><b>Pass a checkpoint, share returns.</b> Read the pages, chat with Lofi, pass, and that share comes straight back to your wallet once the return confirms.</li>
        <li><b>Change your mind.</b> Cancel in the first 24 hours, before any checkpoint has passed, and the whole pledge refunds to your wallet.</li>
        <li><b>Withdraw free balance.</b> Test SUI or DBUSDC sitting in your wallet can be sent to any Sui testnet address from the wallet page. Locked pledge shares cannot be withdrawn until they are earned back or settled.</li>
        <li><b>Miss the end.</b> The final deadline is your goal end plus 3 days, then a 48-hour grace period where you can dispute a result. After that, anyone can settle: passed shares are already yours, unpassed shares route to the real Lofi Foundation address. This is testnet, so no real value reaches the foundation in this demo; on mainnet that routing would send real funds there. What you can lose is the unpassed shares, and nothing else.</li>
      </ol>
    </section>
  );
}
