# ขั้นที่ 8: Order Bump และ Upsell

## Order bump: Credits Kit Admin, $15

แสดงเป็นรายการให้ติ๊กเพิ่มในหน้า Checkout ของ Stripe (ไม่ติ๊กไว้ให้ล่วงหน้า)

**ชื่อบน Stripe:** `Credits Kit Admin`
**คำอธิบายบน Stripe:**

> A private page to look up users, fix a balance with a reason, and compare your credits with Stripe. Add-on for Credits Kit.

**ในไฟล์มีอะไร** (13 ไฟล์ 22 KB)

- ค้นหาผู้ใช้ด้วยอีเมล ดูยอด ออเดอร์ และประวัติ
- เพิ่มหรือลดเครดิตพร้อมเหตุผล บันทึกว่าใครทำเมื่อไร
- เทียบออเดอร์ 30 วันล่าสุดกับ Stripe แล้วกดซ่อมรายการที่ขาด
- เข้าได้เฉพาะคนที่อยู่ในรายชื่อแอดมิน เลือกบังคับ MFA ได้

**ทำไมคนที่กำลังจ่าย Kit ถึงอยากได้:** พอมีลูกค้าจ่ายเงิน คำถามแรกที่เข้ามาคือ "จ่ายแล้วเครดิตไม่เข้า" ถ้าไม่มีหน้านี้ต้องเขียน SQL เองทุกครั้ง ราคา $15 เป็นครึ่งหนึ่งของสินค้าหลัก ตัดสินใจได้โดยไม่ต้องคิดนาน

## One-time upsell: Credits Kit Plans, $25

แสดงบนหน้าขอบคุณหลังจ่ายสำเร็จ ใต้ปุ่มดาวน์โหลด (ไม่ขวางการดาวน์โหลด)

**ข้อความ:**

> ### Want monthly plans too?
> Credits Kit Plans adds subscriptions that come with credits every month. It uses the tables you are about to install, so adding it now saves you a second round.
>
> - Credits arrive with every paid invoice, and never for an unpaid one
> - What is left of a plan's credits ends with the month. Credits that people bought stay
> - Upgrades add the difference for the days that are left
> - 36 automated tests
>
> **$25, one time.** The same 14 days to get your money back. It costs the same if you come back for it later.
>
> [Add Plans for $25] · [No thanks]

**ในไฟล์มีอะไร:** 17 ไฟล์ 32 KB ฐานข้อมูล, Edge Functions 2 ตัว, แผงเลือกแผน และคู่มือ

**ทำไมคนเพิ่งซื้อ Kit ถึงอยากได้:** แพ็กเครดิตเป็นรายได้ครั้งเดียว ส่วนสมาชิกรายเดือนเป็นรายได้ประจำ และใช้ฐานข้อมูลชุดเดียวกัน ทำตอนติดตั้งครั้งแรกง่ายกว่ากลับมาทำทีหลัง

**ซื่อสัตย์เรื่องราคา:** Plans ราคา $25 เสมอ ไม่เขียนว่า "ราคานี้เฉพาะตอนนี้" คำว่า one-time หมายถึงจ่ายครั้งเดียว และหน้าเว็บเสนอเพียงครั้งเดียวต่อออเดอร์

## ผลต่อยอดต่อบิล

| เส้นทาง | ลูกค้าจ่าย | สุทธิ |
|---|---:|---:|
| Kit อย่างเดียว | $29 | $26.59 |
| Kit + Admin | $44 | $40.51 |
| Kit แล้วซื้อ Plans ต่อ (สองบิล) | $54 | $49.47 |
| Complete | $59 | $54.42 |

ในลูกค้า 100 คน ถ้า 10 คนเลือก Complete, 15% ของที่เหลือติ๊ก Admin และ 5% ซื้อ Plans ต่อ ยอดต่อบิลจะเพิ่มจาก $29 เป็น **$35.15**

ถ้าไม่มีใครติ๊กเลยใน 20 ออเดอร์แรก ให้เปลี่ยนคำอธิบายก่อนลดราคา

## ติดตั้งคู่กันได้จริงไหม

ติดตั้งทั้งสามชิ้นในโปรเจกต์เดียวแล้วผ่านชุดทดสอบครบ 179 ข้อ และลองเส้นทางจริงในเบราว์เซอร์: สมัครแผน ซื้อแพ็กเพิ่ม ใช้เครดิต แล้วให้แอดมินซ่อมออเดอร์ ยอดตรงทุกขั้น
