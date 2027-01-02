# เว็บขาย Credits Kit

เว็บแบบไฟล์คงที่ 5 หน้า แต่ละหน้าเป็น HTML ไฟล์เดียวที่มี CSS, ฟอนต์ และ JavaScript อยู่ข้างใน

| หน้า | ใช้ทำอะไร |
|---|---|
| `/` | หน้าขาย |
| `/calculator/` | เครื่องคำนวณราคาเครดิต (ของฟรี) |
| `/launch-pack/` | หน้าโหลดของฟรีหลังยืนยันอีเมล |
| `/thank-you/` | หน้าโหลดไฟล์หลังจ่ายเงิน |
| `/404.html` | หน้าไม่พบ |

## แก้ลิงก์และค่าต่างๆ

แก้ใน `settings.json` แล้ว build ใหม่

| ช่อง | ใส่อะไร |
|---|---|
| `SITE_URL` | ที่อยู่จริงของเว็บนี้ ต้องตรงกับที่ deploy ไม่อย่างนั้นจะไม่นับสถิติ |
| `SHOP_URL` | ที่อยู่ของ Edge Function `shop` |
| `BUY_KIT`, `BUY_COMPLETE`, `BUY_PLANS` | Payment Link ของ Stripe ถ้าเป็นลิงก์ทดสอบ เว็บจะขึ้นแถบ "test mode" และกัน Google ไว้เอง |
| `LEAD_FORM_URL` | ลิงก์ฟอร์มของ Sender.net ว่างไว้ = แจก launch pack โดยไม่ขออีเมล |
| `EXPERIMENT` | `headline`, `offer` หรือ `cta` เพื่อเปิด A/B test ทีละหนึ่งอัน ว่างไว้ = ไม่ทดสอบ |
| `REVIEWS` | รีวิวจากลูกค้าจริงที่อนุญาตแล้ว (ตัวอย่างอยู่ใน `pipeline/09-sales-page.md`) |

**เลิกขาย Complete:** ลบลิงก์ใน `BUY_COMPLETE` ให้เหลือ `""` หน้าราคาจะเหลือ Credits Kit อย่างเดียว

**เลิกเสนอ Plans หลังจ่ายเงิน:** ลบลิงก์ใน `BUY_PLANS`

```
npm install
npm run build
npm test
```

## Deploy จากมือถือ

ใช้ Firebase Hosting แผนฟรี (เก็บไฟล์ 10 GB และส่งข้อมูล 10 GB ต่อเดือน หน้าแรกใช้ 68 KB ต่อการเปิดหนึ่งครั้ง ก่อนเลื่อนลงไปเจอรูป)

1. เปิด [console.firebase.google.com](https://console.firebase.google.com) แล้วสร้างโปรเจกต์ใหม่ชื่อ Credits Kit แยกจากเกม ปิด Google Analytics ได้เลย จดรหัสโปรเจกต์ (Project ID) ไว้
2. เปิด [shell.cloud.google.com](https://shell.cloud.google.com) ด้วยบัญชีเดียวกัน แล้ววางทีละบรรทัด

```
git clone https://github.com/xisrathxngraks-jpg/ai-agent-wordpress-stripe.git
cd ai-agent-wordpress-stripe/landing
npx -y firebase-tools@latest login --no-localhost
npx -y firebase-tools@latest hosting:sites:create credits-kit --project PROJECT_ID
npx -y firebase-tools@latest deploy --only hosting --project PROJECT_ID
```

- ถ้ายังไม่ได้ merge pull request ให้เติม `-b claude/affectionate-goldberg-7ena6v` หลัง `git clone`
- ถ้าชื่อ `credits-kit` มีคนใช้แล้ว ให้เลือกชื่ออื่น แล้วแก้สองที่ก่อน deploy: `"site"` ใน `firebase.json` และ `SITE_URL` ใน `settings.json` จากนั้น build ใหม่
- ถ้าขึ้นว่า Node.js เก่าเกินไป ให้รัน `nvm install 22` ก่อน

3. ใน Supabase เปิดโปรเจกต์ `credits-kit-shop` → Edge Functions → Secrets แล้วเพิ่ม `SHOP_SITE_URL` ให้เป็นที่อยู่ของเว็บนี้ เพื่อให้ลูกค้ากลับมาหน้าขอบคุณของเว็บใหม่

ขั้นตอนนี้ยังไม่ได้ลองกับ Firebase จริง เพราะต้องใช้บัญชีของเจ้าของ แต่ทดสอบ `firebase.json` กับตัวจำลอง hosting แล้ว

## ไฟล์ในโฟลเดอร์

- `src/pages/` หน้าเว็บ และ `src/parts/` ส่วนที่ใช้ซ้ำ
- `src/calculator.js` สูตรคำนวณ
- `src/site.js` นับสถิติโดยไม่ใช้คุกกี้ และส่งต่อ `?src=`
- `src/variant.js` เลือกแบบ A หรือ B
- `src/tests.txt` ชื่อเทสต์ 120 ข้อของสินค้า ต้องอัปเดตเมื่อออกเวอร์ชันใหม่
- `public/` ผลลัพธ์ที่ deploy (commit ไว้ด้วย เพื่อให้ deploy จากมือถือได้โดยไม่ต้อง build)
- ฟอนต์ Schibsted Grotesk ใช้สัญญาอนุญาต OFL (`src/font-license.txt`)
