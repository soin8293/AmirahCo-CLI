using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

class SetupWizardTests {
 static int checks;
 static void Check(bool value,string message){if(!value)throw new Exception(message);checks++;Console.WriteLine("PASS "+message);}
 static Control Find(Control parent,string name){var found=parent.Controls.Find(name,true);if(found.Length!=1)throw new Exception("Missing control: "+name);return found[0];}
 static void Click(Control form,string name){typeof(Button).GetMethod("OnClick",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(Find(form,name),new object[]{EventArgs.Empty});Application.DoEvents();}
 static int Step(SetupWizard form){return (int)typeof(SetupWizard).GetField("step",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(form);}
 static void Capture(Form form,string path){
  if(!form.Visible){form.ShowInTaskbar=false;form.StartPosition=FormStartPosition.Manual;form.Location=new Point(-32000,-32000);form.Show();}
  form.PerformLayout();Application.DoEvents();
  using(var bitmap=new Bitmap(form.Width,form.Height)){form.DrawToBitmap(bitmap,new Rectangle(0,0,bitmap.Width,bitmap.Height));bitmap.Save(path);}
 }
 static void Wait(SetupWizard form){
  var deadline=DateTime.UtcNow.AddSeconds(90);
  while(Step(form)==4&&DateTime.UtcNow<deadline){Application.DoEvents();Thread.Sleep(20);}
  Check(Step(form)!=4,"Installation leaves progress screen within timeout");
 }
 static void Configure(SetupWizard form,string path,string root){
  var handle=form.Handle;
  Check(Step(form)==0,"Starts on welcome screen");Capture(form,Path.Combine(root,"01-welcome.png"));
  var art=(ElricPanel)Find(form,"Elric");
  if(SystemInformation.IsMenuAnimationEnabled&&!SystemInformation.HighContrast){
   int start=art.Frame;
   var deadline=DateTime.UtcNow.AddSeconds(3);
   while(art.Frame==start&&DateTime.UtcNow<deadline){Thread.Sleep(25);Application.DoEvents();}
   Check(art.Frame!=start,"Elric advances while idle");
  }
  using(var picture=new Bitmap(art.Width,art.Height)){
   art.DrawToBitmap(picture,art.ClientRectangle);
   int green=0,white=0;
   for(int x=30;x<62;x++)for(int y=35;y<67;y++){
    Color c=picture.GetPixel(x,y);
    if(c.G>140&&c.R<50)green++;
    if(c.R>205&&c.B>205&&c.G>205)white++;
   }
   Check(green>300&&white>45,"Official logo renders white on emerald");
  }
  Click(form,"Next");Check(Step(form)==1&&!Find(form,"Next").Enabled,"License acceptance is required");
  Click(form,"Next");Check(Step(form)==1,"Next cannot skip license acceptance");
  Check(((TextBox)Find(form,"LicenseNotices")).Text.Contains("MIT License"),"Shipped license notices are readable");
  Check(((TextBox)Find(form,"LicenseNotices")).Text.Contains("\r\n"),"License paragraphs retain Windows line breaks");
  Check(!form.Text.Contains("\u00c2"),"UTF-8 setup title has no mojibake");
  Check(Find(form,"Elric").Width>0,"Elric and the product logo share the persistent side panel");
  ((CheckBox)Find(form,"AcceptLicense")).Checked=true;Capture(form,Path.Combine(root,"02-license.png"));Click(form,"Next");
  ((TextBox)Find(form,"InstallLocation")).Text="relative folder";Click(form,"Next");Check(Step(form)==2,"Relative installation folder is rejected");
  ((TextBox)Find(form,"InstallLocation")).Text="C:Apps";Click(form,"Next");Check(Step(form)==2,"Drive-relative installation folder is rejected");
  ((TextBox)Find(form,"InstallLocation")).Text=Path.Combine(root,"%TEMP%");Click(form,"Next");Check(Step(form)==2,"Shell-expanding percent paths are rejected before install");
  ((TextBox)Find(form,"InstallLocation")).Text="C:\\";Click(form,"Next");Check(Step(form)==2,"Drive root is rejected");
  ((TextBox)Find(form,"InstallLocation")).Text=path;Capture(form,Path.Combine(root,"03-location.png"));Click(form,"Next");
  Check(Step(form)==3,"Spaced folder with apostrophe and ampersand is accepted");
  ((CheckBox)Find(form,"DesktopShortcut")).Checked=false;((CheckBox)Find(form,"StartMenuShortcut")).Checked=false;
  Capture(form,Path.Combine(root,"04-shortcuts.png"));
  Click(form,"Back");Check(Step(form)==2&&Find(form,"InstallLocation").Text==path,"Back preserves chosen location");Click(form,"Next");
  Check(!((CheckBox)Find(form,"DesktopShortcut")).Checked&&!((CheckBox)Find(form,"StartMenuShortcut")).Checked,"Back preserves shortcut selections");
 }
 [STAThread] static int Main(string[] args){
  try{
   string root=Path.GetFullPath(args[0]);
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
   string path=Path.Combine(root,"App & User's folder");
   using(var cancelled=new SetupWizard()){
    var handle=cancelled.Handle;Click(cancelled,"CancelSetup");Check(!Directory.Exists(path),"Cancel before install makes no application folder");
   }
   using(var form=new SetupWizard()){
    Configure(form,path,root);Click(form,"Next");
    Check(Step(form)==4&&!Find(form,"Back").Enabled&&!Find(form,"CancelSetup").Enabled,"Installation disables navigation and duplicate dispatch");
    Click(form,"Next");Check(Step(form)==4,"Duplicate dispatch ignored while installing");
    var bar=(SetupProgress)Find(form,"InstallProgress");
    var until=DateTime.UtcNow.AddSeconds(60);
    while(Step(form)==4&&bar.Percent<55&&DateTime.UtcNow<until){Thread.Sleep(15);Application.DoEvents();}
    Check(bar.Percent>=55&&Find(form,"Percentage").Text==bar.Percent+"%","Percentage tracks verified files");
    Capture(form,Path.Combine(root,"05-progress.png"));Wait(form);
    Check(Step(form)==5,"Real installer reaches Finish");
    Check(File.Exists(Path.Combine(path,"1.0.1-test","bin","amirahcocli.cmd")),"Selected install path reaches the actual installer");
    Check(Find(form,"Next").Text.Contains("Launch AmirahCo CLI"),"Primary action identifies the application");
    Capture(form,Path.Combine(root,"06-finish.png"));
    ((CheckBox)Find(form,"LaunchAfterSetup")).Checked=false;
    Check(Find(form,"Next").Text.Contains("Finish"),"Finish only when launch is disabled");Click(form,"Next");
    Check(!File.Exists(Path.Combine(path,"1.0.1-test","bin","wizard-launch.txt")),"Unchecked Launch does not start the application");
   }
   string blocked=Path.Combine(root,"Blocked installation");Directory.CreateDirectory(blocked);
   string sentinel=Path.Combine(blocked,"1.0.1-test");File.WriteAllText(sentinel,"preserve blocked file");
   using(var form=new SetupWizard()){
    Configure(form,blocked,root);Click(form,"Next");Wait(form);
    Check(Step(form)==6&&Find(form,"Back").Enabled&&!Find(form,"Next").Enabled,"Failed install is actionable without automatic retry");
    var details=(TextBox)Find(form,"InstallStatus");
    Check(details.ReadOnly&&details.ScrollBars==ScrollBars.Vertical,"Failure details are scrollable and selectable");
    int logStart=details.Text.IndexOf("Details: ",StringComparison.Ordinal)+9;
    string log=details.Text.Substring(logStart,details.Text.IndexOf("\r\n",logStart,StringComparison.Ordinal)-logStart);
    Check(File.Exists(log)&&File.ReadAllText(log).Contains("different or incomplete copy"),"Actual setup failure details survive closing the window");
    Check(form.ExitCode==1,"Failed installation retains a failing exit status");
    Check(File.ReadAllText(sentinel)=="preserve blocked file","Failed install preserves pre-existing file");
    Capture(form,Path.Combine(root,"07-failure.png"));Click(form,"Back");
    Check(Step(form)==2,"Failure can return to location selection");
    ((TextBox)Find(form,"InstallLocation")).Text=path;Click(form,"Next");Click(form,"Next");Wait(form);
    Check(Step(form)==5,"Explicit retry reopens and verifies matching installed version");
    Check(form.ExitCode==0,"Successful explicit retry clears the failed exit status");
    Click(form,"Next");
    string launched=Path.Combine(path,"1.0.1-test","bin","wizard-launch.txt");var deadline=DateTime.UtcNow.AddSeconds(10);
    while(!File.Exists(launched)&&DateTime.UtcNow<deadline)Thread.Sleep(20);
    Check(File.Exists(launched),"Finish with Launch starts the installed fixture through the actual command");
   }
   Check(SetupWizard.Quote("C:\\A B\\")=="\"C:\\A B\\\\\"","Windows argument quoting doubles trailing backslash");
   Console.WriteLine("Wizard behavioral checks passed: "+checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}
