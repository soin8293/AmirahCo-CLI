using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

static class Theme {
 internal static readonly Color Base=Color.FromArgb(18,23,26), Field=Color.FromArgb(30,38,41),
  Ink=Color.FromArgb(243,249,247), Muted=Color.FromArgb(175,193,192), Mint=Color.FromArgb(65,231,168);
 internal static Font Face(float size,bool bold=false) {
  return new Font("Segoe UI",size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);
 }
 internal static void Round(Graphics g,Color color,Rectangle rect,int radius) {
  if(rect.Width<1)return;
  int d=Math.Min(rect.Width,2*radius);
  using(var path=new GraphicsPath())
  using(var brush=new SolidBrush(color)){
   path.AddArc(rect.Left,rect.Top,d,d,180,90);
   path.AddArc(rect.Right-d,rect.Top,d,d,270,90);
   path.AddArc(rect.Right-d,rect.Bottom-d,d,d,0,90);
   path.AddArc(rect.Left,rect.Bottom-d,d,d,90,90);
   path.CloseFigure();
   g.FillPath(brush,path);
  }
 }
}

sealed class ActionButton : Button {
 readonly bool primary;
 bool hover;
 internal ActionButton(bool main=false) {
  primary=main;FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
  BackColor=Theme.Base;Font=Theme.Face(14,true);
 }
 protected override void OnMouseEnter(EventArgs e){hover=true;Invalidate();base.OnMouseEnter(e);}
 protected override void OnMouseLeave(EventArgs e){hover=false;Invalidate();base.OnMouseLeave(e);}
 protected override void OnPaint(PaintEventArgs e) {
  Graphics g=e.Graphics;
  g.Clear(BackColor);g.SmoothingMode=SmoothingMode.AntiAlias;
  Color fill=primary?Theme.Mint:Theme.Field;
  if(!Enabled)fill=Color.FromArgb(27,33,36);
  else if(hover)fill=ControlPaint.Light(fill,.18f);
  Theme.Round(g,fill,ClientRectangle,9);
  TextRenderer.DrawText(g,Text,Font,ClientRectangle,!Enabled?Color.Gray:primary?Theme.Base:Theme.Ink,
   TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|(ShowKeyboardCues?0:TextFormatFlags.HidePrefix));
  if(Focused&&ShowFocusCues)ControlPaint.DrawFocusRectangle(g,Rectangle.Inflate(ClientRectangle,-5,-5));
 }
}

sealed class ElricPanel : Panel {
 static readonly string[] Glyphs="0 1 2 3 4 5 6 7 8 9 A B C D E F".Split(' ');
 readonly string[] mask=new string[26];
 readonly int[,] seeds=new int[72,26];
 readonly Timer timer=new Timer{Interval=100};
 readonly Bitmap logo;
 readonly Font glyph=new Font("Consolas",8,FontStyle.Bold,GraphicsUnit.Pixel);
 readonly Font brand=Theme.Face(21,true), small=Theme.Face(13);
 readonly SolidBrush[] colors={new SolidBrush(Color.FromArgb(6,111,86)),new SolidBrush(Color.FromArgb(22,201,144)),
  new SolidBrush(Color.FromArgb(85,249,184)),new SolidBrush(Color.FromArgb(202,255,230))};
 readonly string version;
 internal int Frame {get;private set;}
 internal ElricPanel(string build) {
  Name="Elric";AccessibleName="AmirahCo CLI";DoubleBuffered=true;version=build;
  Assembly assembly=Assembly.GetExecutingAssembly();
  using(var reader=new StreamReader(assembly.GetManifestResourceStream("AmirahCo.Elric")))
   for(int i=0;i<mask.Length;i++)mask[i]=reader.ReadLine();
  using(var stream=assembly.GetManifestResourceStream("AmirahCo.Logo"))
  using(var image=new Bitmap(stream))logo=new Bitmap(image);
  var random=new Random(18);
  for(int x=0;x<72;x++)for(int y=0;y<26;y++)seeds[x,y]=random.Next(16);
  timer.Tick+=delegate {
   if(Visible&&FindForm()!=null&&FindForm().WindowState!=FormWindowState.Minimized){
    Frame=(Frame+1)%2080;Invalidate();
   }
  };
 }
 protected override void OnVisibleChanged(EventArgs e){
  base.OnVisibleChanged(e);
  timer.Enabled=Visible&&SystemInformation.IsMenuAnimationEnabled&&!SystemInformation.HighContrast;
 }
 protected override void OnPaint(PaintEventArgs e) {
  Graphics g=e.Graphics;
  using(var gradient=new LinearGradientBrush(ClientRectangle,Color.FromArgb(8,42,37),Color.FromArgb(3,16,19),65f))
   g.FillRectangle(gradient,ClientRectangle);
  g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
  g.InterpolationMode=InterpolationMode.HighQualityBicubic;
  g.DrawImage(logo,27,32,38,38);
  g.DrawString("AmirahCo CLI",brand,Brushes.White,74,36);
  int left=(Width-288)/2,top=(Height-208)/2;
  string[] symbols=Glyphs;
  for(int x=0;x<72;x++){
   for(int y=-10;y<36;y++){
    int trail=(y-Frame/2-x*7%26+1066)%26;
    char cell=y<0||y>=26?' ':mask[y][x];
    if(cell==' '){
     if((x*11+y*3)%7==0&&trail<6&&(y<0||y>=26||x<5||x>66))
      g.FillRectangle(colors[0],left+x*4,top+y*8,1,trail==0?4:1);
     continue;
    }
    int shade=(cell>'6'?1:0)+(trail<2?2:trail<6?1:0);
    int index=(seeds[x,y]+(Frame+x%4)/4)%symbols.Length;
    g.DrawString(symbols[index],glyph,colors[shade],left+x*4,top+y*8,StringFormat.GenericTypographic);
   }
  }
  g.DrawString("Windows x64    /    "+version,small,colors[2],26,Height-54);
 }
 protected override void Dispose(bool disposing){
  if(disposing){
   timer.Dispose();logo.Dispose();glyph.Dispose();brand.Dispose();small.Dispose();
   foreach(var brush in colors)brush.Dispose();
  }
  base.Dispose(disposing);
 }
}

sealed class SetupProgress : Control {
 readonly Timer timer=new Timer{Interval=22};
 int target;
 double displayed;
 internal int Percent {get{return target;}}
 internal SetupProgress(){
  AccessibleRole=AccessibleRole.ProgressBar;AccessibleName="Installation progress";
  DoubleBuffered=true;
  timer.Tick+=delegate{
   displayed=Math.Min(target,displayed+Math.Max(.25,(target-displayed)*.2));
   Invalidate();
   if(displayed>=target)timer.Stop();
  };
 }
 internal void Report(int value){
  target=Math.Max(0,Math.Min(100,value));
  if(target==0){displayed=0;timer.Stop();}
  else timer.Start();
  AccessibleDescription=target+"%";Invalidate();
 }
 protected override void OnPaint(PaintEventArgs e){
  e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
  Theme.Round(e.Graphics,Color.FromArgb(46,61,62),ClientRectangle,5);
  Theme.Round(e.Graphics,Theme.Mint,new Rectangle(0,0,(int)(Width*displayed/100),Height),5);
 }
 protected override void Dispose(bool disposing){if(disposing)timer.Dispose();base.Dispose(disposing);}
}
