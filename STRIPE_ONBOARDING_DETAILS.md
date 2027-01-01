# ข้อมูลสำหรับกรอกฟอร์มเปิดบัญชี Stripe

ข้อความในกล่องคัดลอกไปวางได้ทันที ตรวจกับเว็บจริงแล้วเมื่อ 1 ม.ค. 2027
ฟอร์มอยู่ที่ <https://dashboard.stripe.com/account/onboarding>

## 1. Industry (MCC)

```
Digital products → Apps
```

- ถ้าช่องนี้ให้ค้นหา พิมพ์ `software` แล้วเลือก **Apps** ในกลุ่ม Digital products ถ้าไม่มี Apps ให้เลือก **Other digital goods**
- รหัสที่ควรได้คือ **MCC 5817** (Digital Goods – Applications) ซึ่งใช้กับซอฟต์แวร์ที่ส่งมอบเป็นไฟล์ดิจิทัล Stripe เป็นผู้กำหนดรหัสสุดท้าย
- ไม่เลือก Software as a service เพราะสินค้าเป็นไฟล์ดาวน์โหลดที่จ่ายครั้งเดียว และไม่เลือก Games เพราะรายได้หลักมาจาก Credits Kit

## 2. Business website

```
https://creditskit.wordpress.com
```

## 3. Product description

```
ISSARA Studio makes and sells two digital products. Credits Kit is a source-code package for developers who use Supabase and Stripe, sold for a one-time payment of $29 USD and delivered as an instant digital download (zip file) immediately after checkout. Astro Fury is our own free browser game, where players can buy optional packs of in-game crystals for $0.99 to $4.99 USD that are added to the game immediately after payment. All payments are one-time payments processed by Stripe, and there are no subscriptions.
```

ข้อความนี้ตรงคำต่อคำกับหน้าแรก (หัวข้อ "Who you are buying from") และหน้า About us (หัวข้อ "What we sell")

## 4. Customer support email และ statement descriptor

Support email:

```
xisrathxngraks@gmail.com
```

Statement descriptor (ชื่อบนใบแจ้งยอดบัตรของลูกค้า 13 จาก 22 ตัวอักษร):

```
ISSARA STUDIO
```

Shortened descriptor (2–10 ตัวอักษร):

```
ISSARA
```

หน้า Refund บอกลูกค้าว่ารายการบนบัตรขึ้นต้นด้วย ISSARA ถ้าใช้ชื่ออื่นต้องแก้หน้านั้นด้วย

## ช่องอื่นที่ฟอร์มอาจถาม

| ช่อง | ค่า |
|---|---|
| ชื่อธุรกิจที่ลูกค้าเห็น (Doing business as) | ISSARA Studio |
| หน้าติดต่อ | https://creditskit.wordpress.com/contact/ |
| Terms of service | https://creditskit.wordpress.com/terms/ |
| Privacy policy | https://creditskit.wordpress.com/privacy-policy/ |
| Refund policy | https://creditskit.wordpress.com/refund-policy/ |

ชื่อจริง ที่อยู่ เบอร์โทร เลขประจำตัว และบัญชีธนาคาร กรอกเองในฟอร์มให้ตรงกับเอกสาร อย่าใส่ในไฟล์นี้ เพราะ repository เป็น public

## ก่อนกดส่ง

1. **แก้หน้ากฎหมายของเกม** <https://astro-fury.web.app/legal.html> เว็บของเราลิงก์ไปที่เกม ผู้ตรวจจึงเปิดหน้านี้ได้ ตอนนี้ยังมีช่องว่าง `{{your email}}` กับ `{{อีเมลของคุณ}}` รวม 4 จุด และเรียกผู้ให้บริการว่า "the Astro Fury team" ให้เปลี่ยนเป็นอีเมลซัพพอร์ตข้างบนและ ISSARA Studio
2. **เลือกประเทศให้ถูก** เพราะเปลี่ยนไม่ได้หลังเปิดใช้งานบัญชี

ถ้าแก้ข้อความบนเว็บหรือในไฟล์นี้ ให้ตรวจว่ายังตรงกันด้วยคำสั่ง `node site/build.mjs && node site/check-live.mjs`

ที่มา: [รายการ Industry ของ Stripe](https://support.stripe.com/questions/setting-an-industry-group-when-creating-a-stripe-account), [รหัส MCC ของ Stripe](https://docs.stripe.com/connect/setting-mcc)
