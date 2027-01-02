# ขั้นที่ 9: ข้อความหน้าขายฉบับเต็ม

ภาษาอังกฤษคือข้อความที่ลูกค้าเห็นและอยู่บนหน้าเว็บในขั้นที่ 10 แล้ว ภาษาไทยคือเหตุผลของแต่ละส่วน ต้นฉบับอยู่ที่ `landing/src/pages/index.html`

## 1. Headline และ Sub-headline

> # Sell prepaid credits in your Supabase app, and test for yourself that none leak
>
> Credits Kit is source code for your own project: Stripe checkout, the webhook, balances, a credits panel, and 120 tests that you run yourself. You pay once and keep all your sales.
>
> **[Buy Credits Kit for $29]** [Test my app for leaks, free]
>
> Instant download. 14 days to get your money back.

บอกผลลัพธ์ก่อน แล้วชวนให้พิสูจน์เอง ไม่เขียนว่า "รับประกันว่าไม่รั่ว" เพราะเราคุมโค้ดส่วนอื่นของลูกค้าไม่ได้

ข้างหัวข้อมีภาพเดโม กดแล้วเห็นผลทดลองจริงของเรา:

> **A user has credits for 5 answers and sends 20 requests at the same moment.**
>
> | Read the balance, subtract later | Credits Kit: reserve first |
> |---|---|
> | 20 answers, 1 paid for | 5 answers, 5 paid for |
>
> A replay of what we measured on one Supabase project. Eight runs, the same numbers each time.

## 2. ปัญหาที่ลูกค้าเจอ

> ## A credits system looks like one column and a webhook, until people pay
>
> **“I paid and got nothing.”**
> Supabase asks for a login before your code runs. Stripe has no login, so its webhook gets a `401` and your app never hears about the payment. One deploy without the right setting brings the problem back.
> *In the kit:* the doctor tests this first and names the setting. If the webhook is late, the return page asks Stripe and adds the credits.
>
> **“It worked in test mode.”**
> Test mode and live mode sign their events with different secrets. With the wrong one, your webhook refuses every real payment, on the day you launch.
> *In the kit:* the doctor compares paid orders in Stripe with the credits in your database and lists the ones that are missing.
>
> **“The model bill is higher than my sales.”**
> Code that reads a balance now and subtracts later lets requests that arrive together spend the same credits. That takes no hacker. Two open tabs are enough.
> *In the kit:* credits are set aside in one locked step, before your model is called.
>
> **“You charged me for an error.”**
> Models stop halfway and people close the tab. Refunds and disputes happen in Stripe, while the credits stay in your database and can still be spent.
> *In the kit:* a failed job costs nothing. A refund or a dispute takes the credits back.

หัวข้อแต่ละอันคือประโยคที่ลูกค้าของเขาหรือตัวเขาเองพูด ไม่ใช่รีวิว จึงไม่ใส่ชื่อคนไว้

## 3. ทางออกและกลไกการทำงาน

> ## Wrap your work in one function
>
> 1. **Reserve.** The most this job can cost is set aside first. Postgres locks the balance while it does that, so two requests cannot take the same credits. Too few credits? Your code never starts.
> 2. **Work.** Your own code runs: one model call, five of them, or a PDF export.
> 3. **Charge.** The user pays what the job really cost and the rest is free again. If your code throws an error, they pay nothing.
>
> ```ts
> const job = await withCredits({
>   userId: user.id,
>   max: 10,                    // the most it can cost
>   key: `chat:${request_id}`,  // a retry is not charged twice
>   note: "Chat reply",         // what the user sees
> }, async () => {
>   const answer = await ask(prompt);
>   return {
>     result: answer.text,
>     cost: answer.totalTokens / 1000,
>   };
> });
> ```
>
> Streamed answers work the same way. If somebody closes the tab halfway, they pay for the part that was sent.

ผู้ซื้อเป็นนักพัฒนา โค้ด 12 บรรทัดตอบคำถาม "ใช้ยากไหม" ได้เร็วกว่าย่อหน้ายาวๆ

## 4. สิ่งที่จะได้รับ

> ## What you download
>
> A zip file with 38 files of SQL, TypeScript and guides. It is code you can read and change, and it runs in your own Supabase project.
>
> - **The database.** Five tables and the functions that change them. Every change is a line in a ledger that nobody can edit, not even your own server.
> - **Checkout, webhook and return page.** Three Edge Functions for payments, refunds and disputes. Each one also comes as a single file that you can paste into the Supabase dashboard.
> - **The credits panel.** A React component with the balance, your packs and the history. It takes its look from your app. For everything that is not React there is a small TypeScript client.
> - **The doctor.** A script that checks your real project and says which setting is wrong and how to fix it. It never prints a key.
> - **Two examples to copy.** One normal job and one streamed answer, with notes on calling a real model.
> - **Instructions for your AI tool.** Tell Claude Code, Cursor or Codex: “Read credits-kit/AGENTS.md and install the credits kit.” Or follow the setup guide by hand.

ภาพประกอบคือแผงเครดิตที่ถ่ายจากแอปทดสอบจริง และคำบรรยายภาพบอกไว้ว่าเป็นแอปทดสอบ

## 5. หลักฐาน

> ## 120 tests, and you can read every name
>
> They run on your own computer, against a real local Supabase and a stand-in for Stripe, so you need no keys and pay nothing. On January 2, 2027 all 120 passed in a new project that was set up from the same zip file you download.
>
> A stand-in is not the real Stripe. The setup guide ends with a purchase in your own Stripe test mode, and the doctor checks the result.

ใต้ข้อความมีชื่อเทสต์ครบทั้ง 120 ข้อให้กดดู แบ่งเป็น 9 กลุ่ม และตัวอย่างผลของ doctor ที่เจอปัญหา

### ช่องใส่รีวิวจริง

ตอนนี้ยังไม่มีลูกค้า หน้าเว็บจึงไม่มีส่วนรีวิว เมื่อลูกค้าจริงอนุญาตแล้วให้เติมใน `landing/settings.json` แล้ว build ใหม่ ส่วน "What customers say" จะขึ้นเอง

```json
"REVIEWS": [
  { "text": "ข้อความที่ลูกค้าเขียนเอง คำต่อคำ", "name": "ชื่อที่ลูกค้าให้ใช้", "link": "https://โปรไฟล์หรือเว็บของลูกค้า" }
]
```

ข้อความขอรีวิว (ส่งหลังซื้อ 14 วัน เฉพาะคนที่เคยเขียนมาหาเรา):

> Hi, you bought Credits Kit two weeks ago. Did it do what you needed? I would like to hear it either way. If you are happy for me to quote you on the website, tell me which name and link to use. There is nothing in return, and a bad review is useful too.

ห้ามให้ของแลกรีวิว ห้ามแก้ข้อความ และห้ามซ่อนคำวิจารณ์ที่ลูกค้าอนุญาตให้ใช้

## 6. ราคา

> ## Pay once, use it in every project
>
> No monthly fee and no share of your sales. Your own projects and the projects you build for clients are included. Prices are in US dollars.
>
> | Credits Kit | Credits Kit Complete |
> |---|---|
> | **$29** once | **$59** once |
> | For selling packs of credits. | For packs and monthly plans, with a page to look after your customers. |
> | Checkout, webhook, refunds and disputes | Everything in Credits Kit |
> | Balances that hold when requests arrive together | **Admin:** look up users, fix a balance with a reason, and compare your credits with Stripe |
> | The credits panel and two examples to copy | **Plans:** monthly plans that come with credits. Upgrades add the difference for the days that are left |
> | The doctor and 120 tests | 179 tests in total |
> | Setup guide and instructions for your AI tool | |
> | **[Buy Credits Kit for $29]** | **[Buy Complete for $59]** |
> | You can add the admin page for $15 at checkout. | One by one, the three cost $69. |

$69 คือราคาจริงเมื่อซื้อแยก (29 + 15 + 25) ไม่ใช่ราคาที่ตั้งขึ้นมาเพื่อขีดฆ่า

## 7. การรับประกัน

> ### 14 days to change your mind
>
> If Credits Kit is not right for you, write to us within 14 days and you get the full price back. You do not have to give a reason. We only ask you to remove the kit from your projects. The details are in the refund policy.

## 8. เหมาะกับใคร และไม่เหมาะกับใคร

> **Buy it if**
> - your app uses Supabase, and people sign in with Supabase Auth
> - you have a Stripe account, or can open one
> - you want to sell packs of credits that people use up
> - you want to own the code and the data
>
> **Do not buy it if**
> - your app runs on another database
> - you cannot open your own Supabase project, because your app builder hides it
> - you need one balance for a whole team, or credits that expire. Both are missing
> - you are looking for the AI feature itself. You bring that

ส่วนนี้ลดการคืนเงิน เพราะคนที่ไม่เหมาะจะรู้ก่อนซื้อ

## 9. FAQ

> **Can my AI tool not write this for me?**
> It can write most of it. The slow part is proving that it holds: requests that arrive together, events that arrive twice, refunds after the credits are spent. That is what the 120 tests are for. Your AI tool can still do the work, because AGENTS.md tells it how to install the kit and how to check the result.
>
> **I built my app with Lovable, Bolt or Cursor. Does it work?**
> Yes, if you can open your Supabase project. You can install it without a terminal by pasting the SQL and the functions into the Supabase dashboard. The doctor and the tests need Node.js 20.12 or newer on a computer.
>
> **Do you see my data or take a share of my sales?**
> No. The code runs in your own Supabase and Stripe accounts and never contacts us. It keeps working whether we exist or not.
>
> **Which versions is it made for?**
> We tested version 1.1.0 with Supabase CLI 3.8, Postgres 17, stripe-node 23.4 and React 19. Updates to version 1 are free.
>
> **Can I sell monthly plans too?**
> Yes, with Credits Kit Plans. It is part of Complete, or an add-on for $25. Every paid invoice brings the credits of the month. What is left of them ends with the month, and credits that people bought stay.
>
> **What about sales tax and VAT?**
> The kit does not work out taxes. You can turn on Stripe Tax, and refunds are still counted correctly.
>
> **May I use it for clients?**
> Yes, in as many projects as you like, and you may hand them over with the code inside. You may not resell or publish the kit itself. That includes public repositories.
>
> **How do I get help and updates?**
> Write to our support address. We answer within one day. Send us what the doctor prints. Your download button works for 30 days and always gives you the newest version 1. After that, write to us from the address you used at checkout and we send you a new link.
>
> **Why are there no customer reviews?**
> Credits Kit is new. It went on sale in January 2027, and we do not make reviews up. Until there are real ones, you can read the names of all tests, run the free leak test on your own app, and ask for your money back within 14 days.

## 10. CTA ปิดท้าย

> ## Install it in test mode today and see your first credits arrive
>
> **[Buy Credits Kit for $29]**

ก่อนถึงปุ่มสุดท้ายมีกล่องของฟรี "Test your own app for leaks, free" สำหรับคนที่ยังไม่พร้อมซื้อ

## ที่ตั้งใจไม่ใส่

ไม่มีนาฬิกานับถอยหลัง ไม่มีราคาขีดฆ่า ไม่มีจำนวนคงเหลือ ไม่มีรีวิวหรือโลโก้ลูกค้าสมมติ ไม่มีตัวเลขรายได้ที่ลูกค้า "อาจทำได้" และไม่มีคำว่า "เหลือเวลาอีก"
