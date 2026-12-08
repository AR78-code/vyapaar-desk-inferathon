from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,features
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
root=Path(__file__).resolve().parent.parent
out=root/'fixtures';out.mkdir(exist_ok=True)
fontpath='/System/Library/Fonts/Supplemental/Arial Unicode.ttf'
if not Path(fontpath).exists():fontpath='/System/Library/Fonts/Kohinoor.ttc'
def font(size):return ImageFont.truetype(fontpath,size)
def note(name,title,lines):
 im=Image.new('RGB',(1100,850),'#e7e8de');d=ImageDraw.Draw(im)
 d.rounded_rectangle((65,55,1035,785),radius=4,fill='#fffef6',outline='#d0d2c5',width=2)
 d.text((115,95),'CUSTOMER ORDER / ग्राहक का ऑर्डर',fill='#53624c',font=font(25))
 d.line((115,155,985,155),fill='#b8c3aa',width=2)
 d.text((115,190),title,fill='#152f25',font=font(38))
 y=285
 for line in lines:
  d.text((115,y),line,fill='#263c35',font=font(38));y+=85
 d.text((115,700),'SYNTHETIC DEMO · 08 DEC 2026',fill='#899079',font=font(21))
 im.save(out/name)
note('unclear-order.png','शर्मा किराना',['Parle G के 5 packet भेजना।','कौन सा पैक है? नाम बस Parle G लिखा है।'])
note('credit-order.png','गुप्ता जनरल स्टोर',['Aashirvaad Atta 5kg के 2 bag भेजना।','Tata Salt 1kg के 10 packet भी भेजना।'])
p=out/'purchase-order.pdf';c=canvas.Canvas(str(p),pagesize=(595,842));c.setTitle('Synthetic purchase order - Patel Supermart')
c.setFillColor(HexColor('#193b2b'));c.rect(0,720,595,122,fill=1,stroke=0);c.setFillColor(HexColor('#d4f2a4'));c.setFont('Helvetica',11);c.drawString(45,790,'PATEL SUPERMART / SYNTHETIC DEMO');c.setFillColor(HexColor('#ffffff'));c.setFont('Helvetica-Bold',27);c.drawString(45,748,'Purchase order')
c.setFillColor(HexColor('#263c35'));c.setFont('Helvetica',11)
for y,t in [(675,'PO reference: PS-2026-1208'),(650,'Customer: Patel Supermart (C002)'),(625,'Requested delivery: 2026-12-09'),(600,'Supplier: Nirmal Distributors')]:c.drawString(45,y,t)
c.setFillColor(HexColor('#eef3e7'));c.rect(45,510,505,40,fill=1,stroke=0);c.setFillColor(HexColor('#193b2b'));c.setFont('Helvetica-Bold',11);c.drawString(58,525,'PRODUCT / PACK SIZE');c.drawString(365,525,'QUANTITY');c.drawString(465,525,'UNIT');c.setFont('Helvetica',12);c.drawString(58,478,'Aashirvaad Atta 5kg');c.drawString(385,478,'12');c.drawString(470,478,'bags');c.setStrokeColor(HexColor('#dbe3d2'));c.line(45,456,550,456);c.setFont('Helvetica',11);c.drawString(45,405,'Please propose partial fulfilment if stock is limited.');c.drawString(45,382,'Any remaining quantity should be listed as a backorder.');c.setFillColor(HexColor('#7f8c76'));c.setFont('Helvetica',9);c.drawString(45,80,'Synthetic document for Infer-a-Thon. No real order or payment.');c.save()
print('Created 2 order images and 1 purchase-order PDF.')
