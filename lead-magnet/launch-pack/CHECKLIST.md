# Before you sell credits: 12 checks

For apps on Supabase and Stripe. Do them in Stripe's test mode with a test user. Each check says what
to do, what you should see, and what to change if you see something else.

## Getting paid

### 1. Stripe reaches your webhook

```
curl -i -X POST https://YOUR-PROJECT.supabase.co/functions/v1/YOUR-WEBHOOK
```

**Good:** a `400` from your own code, because the request has no signature.

**If you see `401` and a header called `sb-error-code`:** Supabase asked for a login before your code ran.
Stripe has no login, so every payment event is lost. Turn the check off for this one function in
`supabase/config.toml`, deploy, and run the line again:

```toml
[functions.YOUR-WEBHOOK]
verify_jwt = false
```

Your function then has to check Stripe's signature itself. Repeat this test after every deploy, because a
deploy without this setting turns the login back on.

### 2. The signing secret belongs to this webhook

In Stripe, open your webhook, pick an event and press Resend.

**Good:** `200`.

**If you see `400`:** the signing secret is from another webhook. Test mode, live mode and the Stripe CLI
each have their own. Copy the one on the page you are looking at.

### 3. The same event twice gives credits once

Press Resend three more times on the event of a finished payment.

**Good:** the balance does not change.

**If it grows:** store the Checkout Session id with a unique constraint, in the same transaction that adds
the credits. Stripe does send events more than once.

### 4. Credits arrive even if the webhook is late

Disable the webhook in Stripe, buy a pack with the card `4242 4242 4242 4242`, and come back to your app.

**Good:** the credits are there, or the page says that they are on their way and they arrive once you
enable the webhook and resend the event.

**If nothing happens:** let your success page ask your server about the payment, and let the server ask
Stripe. Both paths have to go through the same "give credits once" code from check 3.

### 5. The browser cannot choose the price

Open the developer tools, find the request your Buy button sends, and change the price or the number of
credits in it.

**Good:** the change is ignored or refused.

**If it works:** send only the id of the pack. The server looks up the price and the credits.

### 6. Nobody can collect somebody else's purchase

Finish a purchase as user A. Copy the address of the success page and open it as user B.

**Good:** B gets nothing.

**If B gets credits:** save the user id when you create the Checkout Session, and give the credits to that
user only.

## Spending

### 7. Twenty requests at once cannot share one balance

Give a test user credits for five requests, then run the script in this folder:

```
node leak-test.mjs --url https://YOUR-APP/your-endpoint --paid 5 \
  --header "Authorization: Bearer THE-TEST-USERS-TOKEN" \
  --body '{"prompt":"Say hi"}'
```

**Good:** `No leak: exactly the 5 paid requests succeeded.`

**If it says LEAK:** your code reads the balance first and subtracts later, so all requests see the same
balance. Check and subtract in one statement:

```sql
update profiles set credits = credits - 10
where id = :user and credits >= 10
returning credits;
```

No row came back? Then there were not enough credits, and the request stops before the model is called.

### 8. A failed job costs nothing

Put a wrong model key into your test project and send one request.

**Good:** the user sees an error and has the same balance as before.

**If credits are gone:** give them back when the work throws an error, in a `catch` or `finally`.

### 9. A closed tab is handled

Start a long streamed answer and close the tab halfway.

**Good:** the user paid for the part that was written, and nothing stays blocked.

**If the answer was free, or the whole maximum is gone:** count what you have sent, and settle the bill
when the stream ends for any reason.

### 10. The longest answer is covered

Look up your `max_tokens` and multiply it by the price of an output token. Add the longest input you
accept.

**Good:** you check for, or reserve, at least that many credits before you call the model.

**If not:** one user with one credit can start your most expensive request. Lower `max_tokens`, limit the
input, or reserve more.

## Refunds and records

### 11. A refund takes the credits back

Refund a test payment in Stripe: once in full, once only half of it, and once after the credits were spent.

**Good:** all, half, and a balance that stays at or below zero until the user buys again.

**If nothing changes:** handle the event `charge.refunded`. Work from the total refunded amount Stripe
reports, not from each event, so a repeated event changes nothing. Then do the same for disputes.

### 12. The books balance, and the browser cannot write in them

Open your app as a normal user and run this in the browser console, with your own table and column:

```js
await supabase.from("profiles").update({ credits: 999999 }).eq("id", USER_ID).select()
```

**Good:** an error or an empty result, and the same balance after a reload.

**If it works:** anybody can give themselves credits. Take the update right away from `anon` and
`authenticated`, and change balances only on the server.

Then compare each balance with the sum of its history. If you have no history, add a table for it now.
It is the only way to answer a customer who asks where their credits went.

---

Made by ISSARA Studio. Free to use and share under the MIT license.

If you would rather not build this part yourself, [Credits Kit]({{SITE_URL}}/?src=checklist) does all
twelve and comes with the tests to check it.
