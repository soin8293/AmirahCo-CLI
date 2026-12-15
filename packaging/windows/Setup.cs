using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Windows.Forms;
using System.Drawing;
using System.ComponentModel;
using System.Text;
[assembly:AssemblyTitle("AmirahCo CLI Pilot Setup")]
[assembly:AssemblyVersion("1.0.0.0")]
class Setup {
 const string PayloadHash="PAYLOAD_SHA256";
 internal static void Extract(string folder) {
  if(Directory.Exists(folder)||File.Exists(folder))throw new IOException("The setup folder already exists. Choose a fresh folder.");
  Directory.CreateDirectory(folder);
  var acl=new DirectorySecurity();acl.SetAccessRuleProtection(true,false);
  var sid=WindowsIdentity.GetCurrent().User;
  acl.AddAccessRule(new FileSystemAccessRule(sid,FileSystemRights.FullControl,InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit,PropagationFlags.None,AccessControlType.Allow));
  new DirectoryInfo(folder).SetAccessControl(acl);
  foreach(string name in new[]{"payload.zip","install.ps1","install.cmd"}){
   using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("AmirahCo."+name))
   using(var output=new FileStream(Path.Combine(folder,name),FileMode.CreateNew,FileAccess.Write,FileShare.None)){
    if(input==null)throw new IOException("Setup content is missing.");input.CopyTo(output);
   }
  }
  using(var hash=SHA256.Create())using(var file=File.OpenRead(Path.Combine(folder,"payload.zip")))
   if(BitConverter.ToString(hash.ComputeHash(file)).Replace("-","").ToLowerInvariant()!=PayloadHash)throw new IOException("Setup content verification failed.");
 }
 [STAThread] static int Main(string[] args) {
  bool extractOnly=args.Length==2&&args[0]=="--extract-only";
  try {
   if(args.Length>0&&!extractOnly)return 2;
   if(extractOnly){Extract(Path.GetFullPath(args[1]));return 0;}
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   using(var wizard=new SetupWizard()){Application.Run(wizard);return wizard.ExitCode;}
  } catch(Exception e){if(!extractOnly)MessageBox.Show(e.Message,"AmirahCo CLI Pilot",MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
 }
}

class SetupWizard : Form {
 readonly Panel page=new Panel();
 readonly Label title=new Label();
 readonly Button back=new ActionButton(),next=new ActionButton(true),cancel=new ActionButton();
 readonly CheckBox accept=new CheckBox(),desktop=new CheckBox(),menu=new CheckBox(),launch=new CheckBox();
 readonly TextBox location=new TextBox(),license=new TextBox();
 readonly TextBox failureDetails=new TextBox();
 readonly Label pathError=new Label(),status=new Label();
 readonly Label caption=new Label(),percent=new Label();
 readonly SetupProgress progress=new SetupProgress();
 readonly Control[] shared;
 readonly BackgroundWorker worker=new BackgroundWorker();
 int step;
 bool busy,installed;
 string applicationPath;
 internal int ExitCode {get;private set;}
 internal SetupWizard() {
  shared=new Control[]{progress,status,percent,accept,license,location,pathError,desktop,menu,launch,failureDetails};
  Text="AmirahCo CLI Setup";Name="SetupWizard";
  Font=Theme.Face(15);AutoScaleMode=AutoScaleMode.None;
  BackColor=Theme.Base;ForeColor=Theme.Ink;
  ClientSize=new Size(882,528);
  FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;StartPosition=FormStartPosition.CenterScreen;
  Icon=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
  var art=new ElricPanel("INSTALL_VERSION"){Dock=DockStyle.Left,Width=338};
  var body=new Panel{Location=new Point(378,0),Size=new Size(464,528)};
  caption.SetBounds(0,42,460,24);caption.ForeColor=Theme.Mint;caption.Font=Theme.Face(13,true);
  title.SetBounds(0,78,464,46);title.Font=Theme.Face(29,true);
  page.SetBounds(0,139,464,290);page.AutoScroll=true;
  var line=new Panel{BackColor=Theme.Field,Location=new Point(0,444),Size=new Size(464,1)};
  cancel.Text="Cancel";cancel.Name="CancelSetup";cancel.SetBounds(0,466,92,40);
  back.Text="&Back";back.Name="Back";back.SetBounds(225,466,92,40);
  next.Name="Next";next.SetBounds(329,466,135,40);
  body.Controls.AddRange(new Control[]{caption,title,page,line,cancel,back,next});
  Controls.AddRange(new Control[]{body,art});
  page.TabIndex=0;back.TabIndex=1;next.TabIndex=2;cancel.TabIndex=3;
  foreach(var field in new[]{license,location,failureDetails}){
   field.ForeColor=Theme.Ink;field.BackColor=Theme.Field;field.BorderStyle=BorderStyle.FixedSingle;
  }
  percent.Font=Theme.Face(36,true);
  launch.CheckedChanged+=delegate{if(step==5)next.Text=launch.Checked?"&Launch AmirahCo CLI":"&Finish";};
  back.Click+=delegate{ShowStep(step==6?2:step-1);};
  next.Click+=delegate{Advance();};cancel.Click+=delegate{Close();};
  FormClosing+=delegate(object sender,FormClosingEventArgs e){if(busy)e.Cancel=true;};
  AcceptButton=next;CancelButton=cancel;
  accept.Name="AcceptLicense";accept.Text="I &accept the license terms shown above.";accept.AutoSize=true;
  accept.CheckedChanged+=delegate{if(step==1)next.Enabled=accept.Checked;};
  license.Name="LicenseNotices";license.Multiline=true;license.ReadOnly=true;license.ScrollBars=ScrollBars.Vertical;
  license.TabStop=true;
  using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("AmirahCo.licenses.txt")){
   if(stream==null)throw new IOException("Setup license notices are missing. Obtain an intact installer.");
   using(var reader=new StreamReader(stream))license.Text=reader.ReadToEnd().Replace("\r\n","\n").Replace("\n",Environment.NewLine);
  }
  location.Name="InstallLocation";location.Text=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs\\AmirahCo CLI");
  location.TextChanged+=delegate{pathError.Text="";};
  desktop.Name="DesktopShortcut";desktop.Text="Create a &Desktop shortcut";desktop.Checked=true;desktop.AutoSize=true;
  menu.Name="StartMenuShortcut";menu.Text="Create a &Start menu shortcut";menu.Checked=true;menu.AutoSize=true;
  launch.Name="LaunchAfterSetup";launch.Text="&Open the app when setup closes";launch.Checked=true;launch.AutoSize=true;
  worker.WorkerReportsProgress=true;
  worker.DoWork+=Install;
  worker.ProgressChanged+=delegate(object sender,ProgressChangedEventArgs e){progress.Report(e.ProgressPercentage);percent.Text=progress.Percent+"%";status.Text=(string)e.UserState;};
  worker.RunWorkerCompleted+=delegate(object sender,RunWorkerCompletedEventArgs e){
   busy=false;
   if(e.Error!=null){ExitCode=1;ShowStep(6);failureDetails.Text="Setup did not finish. Your profiles and projects were not reset.\r\n\r\n"+e.Error.Message;}
   else{ExitCode=0;applicationPath=(string)e.Result;installed=true;ShowStep(5);}
  };
  ShowStep(0);
 }
 Label Description(string text,int y,int height){
  var label=new Label{Text=text,UseMnemonic=false,Location=new Point(0,y),Size=new Size(462,height),ForeColor=Theme.Muted};
  page.Controls.Add(label);return label;
 }
 void ShowStep(int value){
  foreach(Control field in shared)page.Controls.Remove(field);
  while(page.Controls.Count>0)page.Controls[0].Dispose();
  step=value;page.AutoScrollPosition=Point.Empty;
  back.Visible=step>0&&step<4||step==6;back.Enabled=back.Visible;
  cancel.Visible=step!=4&&step!=5;cancel.Enabled=step!=4;
  next.Visible=step!=4&&step!=6;next.Enabled=step!=4&&step!=6;
  next.SetBounds(step==5?254:329,466,step==5?210:135,40);
  next.Text=step==0?"Get &started":step==3?"&Install":step==5?(launch.Checked?"&Launch AmirahCo CLI":"&Finish"):"&Next";
  caption.Text=step==6?"SETUP   /   ACTION REQUIRED":step==5?"SETUP   /   COMPLETE":"WINDOWS SETUP    /    STEP "+(step+1)+" OF 5";
  switch(step){
   case 0:
    title.Text="Welcome to AmirahCo CLI";
    Description("Plan projects, write code and review changes with AI agents in your terminal.",0,60);
    string[] items={"Choose your install folder and shortcuts","Keep your projects, sessions and settings","Connect your API key after setup"};
    for(int i=0;i<items.Length;i++){
     int y=99+i*44;
     page.Controls.Add(new Label{Text="✓",Font=Theme.Face(17,true),ForeColor=Theme.Mint,Location=new Point(0,y-2),Size=new Size(26,30)});
     var item=Description(items[i],y,30);item.Left=30;item.Width=430;item.ForeColor=Theme.Ink;
    }
    Description("The default location requires no administrator access.",251,34);break;
   case 1:
    title.Text="License and notices";
    license.SetBounds(0,0,462,173);accept.Location=new Point(0,188);
    page.Controls.Add(license);page.Controls.Add(accept);
    Description("Hosted API access requires separate approval and is subject to service terms.",228,55);
    next.Enabled=accept.Checked;break;
   case 2:
    title.Text="Install location";
    Description("Choose where to install the app. Saved projects and profile data stay in their existing locations.",0,56);
    var label=new Label{Text="Application &folder",AutoSize=true,Location=new Point(0,78)};
    location.SetBounds(0,110,345,30);
    var browse=new ActionButton{Text="B&rowse…",Name="Browse",Location=new Point(358,104),Size=new Size(104,36)};
    browse.Click+=delegate{using(var dialog=new FolderBrowserDialog()){dialog.Description="Choose the AmirahCo CLI installation folder";dialog.SelectedPath=location.Text;if(dialog.ShowDialog(this)==DialogResult.OK)location.Text=dialog.SelectedPath;}};
    pathError.Name="LocationError";pathError.SetBounds(0,149,462,66);pathError.ForeColor=Color.FromArgb(255,159,149);
    page.Controls.AddRange(new Control[]{label,location,browse,pathError});
    Description("Setup keeps previous versions in separate folders for recovery.",225,62);break;
   case 3:
    title.Text="Create shortcuts";
    Description("Choose how to open AmirahCo CLI. Existing shortcuts stay in place if you leave an option unchecked.",0,64);
    desktop.Location=new Point(0,82);menu.Location=new Point(0,125);page.Controls.AddRange(new Control[]{desktop,menu});
    Description("Install to",184,26);
    page.Controls.Add(new TextBox{ReadOnly=true,Text=location.Text,BackColor=Theme.Field,ForeColor=Theme.Ink,BorderStyle=BorderStyle.FixedSingle,Location=new Point(0,214),Width=462});break;
   case 4:
    title.Text="Installing AmirahCo CLI";
    Description("Keep this window open while setup checks the package and installs the application.",0,64);
    percent.Name="Percentage";percent.SetBounds(0,87,462,56);percent.ForeColor=Theme.Mint;percent.Text="0%";
    progress.Name="InstallProgress";progress.SetBounds(0,157,462,10);progress.Report(0);
    status.Name="InstallStatus";status.SetBounds(0,189,462,65);status.Text="Preparing setup…";
    page.Controls.AddRange(new Control[]{percent,progress,status});break;
   case 5:
    title.Text="Ready to build";
    Description("AmirahCo CLI is installed. Open the app to connect your own API key or request tester access.",0,65);
    Description("Installed in",97,25);
    page.Controls.Add(new TextBox{ReadOnly=true,Text=applicationPath,BackColor=Theme.Field,ForeColor=Theme.Ink,BorderStyle=BorderStyle.FixedSingle,Location=new Point(0,128),Width=462});
    launch.Location=new Point(0,208);page.Controls.Add(launch);break;
   case 6:
    title.Text="Installation interrupted";back.Left=370;
    failureDetails.Name="InstallStatus";failureDetails.Multiline=true;failureDetails.ReadOnly=true;failureDetails.ScrollBars=ScrollBars.Vertical;failureDetails.SetBounds(0,0,462,182);page.Controls.Add(failureDetails);
    Description("Choose Back to check the location and try again, or Cancel to exit. Setup will wait for your choice.",204,80);break;
  }
  if(step!=6)back.Left=225;
 }
 protected override void Dispose(bool disposing){
  if(disposing&&shared!=null)foreach(Control field in shared)field.Dispose();
  base.Dispose(disposing);
 }
 void Advance(){
  if(busy||step==4||step==6)return;
  if(step==1&&!accept.Checked)return;
  if(step==2){
   try{
    string path=location.Text.Trim();
    if(String.IsNullOrEmpty(path)||path.Length<3||!Char.IsLetter(path[0])||path[1]!=':'||(path[2]!='\\'&&path[2]!='/')||path.IndexOfAny(Path.GetInvalidPathChars())>=0)throw new IOException("Choose a full local folder path, such as C:\\Apps\\AmirahCo CLI.");
    if(path.IndexOf('%')>=0)throw new IOException("Choose a folder without a % character so Windows can open the application and its shortcuts reliably.");
    path=Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar);
    if(String.Equals(path,Path.GetPathRoot(path).TrimEnd(Path.DirectorySeparatorChar),StringComparison.OrdinalIgnoreCase)||File.Exists(path))throw new IOException("Choose an application folder, not a drive root or an existing file.");
    location.Text=path;
   }catch(Exception e){pathError.Text=e.Message;location.Focus();return;}
  }
  if(step==3){if(!accept.Checked){ShowStep(1);return;}ShowStep(4);busy=true;worker.RunWorkerAsync(new object[]{location.Text,desktop.Checked,menu.Checked});return;}
  if(step==5){
   if(installed&&launch.Checked){
    try{
     string launcher=Path.Combine(applicationPath,"bin\\amirahcocli.cmd");
     var start=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),"cmd.exe"),"/d /c \"\""+launcher+"\"\"");
     start.UseShellExecute=true;start.WorkingDirectory=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
     Process.Start(start);
    }catch(Exception e){MessageBox.Show(this,"The application is installed, but could not open: "+e.Message,"AmirahCo CLI",MessageBoxButtons.OK,MessageBoxIcon.Warning);return;}
   }
   Close();return;
  }
  ShowStep(step+1);
 }
 internal static string Quote(string value){
  var result=new StringBuilder("\"");int slashes=0;
  foreach(char c in value){
   if(c=='\\'){slashes++;continue;}
   result.Append('\\',c=='"'?slashes*2+1:slashes);result.Append(c);slashes=0;
  }
  return result.Append('\\',slashes*2).Append('"').ToString();
 }
 void Install(object sender,DoWorkEventArgs args){
  var options=(object[])args.Argument;
  string folder=Path.Combine(Path.GetTempPath(),"AmirahCoCLI-setup-"+Guid.NewGuid().ToString("N"));
  worker.ReportProgress(1,"Verifying setup content…");Setup.Extract(folder);
  string receipt=Path.Combine(folder,"installed.json");
  string ps=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),"WindowsPowerShell\\v1.0\\powershell.exe");
  string arguments="-NoProfile -ExecutionPolicy Bypass -File "+Quote(Path.Combine(folder,"install.ps1"))+" -InstallRoot "+Quote((string)options[0])+" -ReceiptPath "+Quote(receipt)+" -ReportProgress";
  if(!(bool)options[1])arguments+=" -NoDesktopShortcut";
  if(!(bool)options[2])arguments+=" -NoStartMenuShortcut";
  var start=new ProcessStartInfo(ps,arguments){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=folder,RedirectStandardOutput=true,RedirectStandardError=true};
  var errors=new StringBuilder();
  using(var process=new Process()){
   process.StartInfo=start;
   process.OutputDataReceived+=delegate(object s,DataReceivedEventArgs e){
    if(e.Data==null||!e.Data.StartsWith("AMR_SETUP_PROGRESS|"))return;
    string[] parts=e.Data.Split(new[]{'|'},3);int percent;
    if(parts.Length==3&&Int32.TryParse(parts[1],out percent))worker.ReportProgress(percent,parts[2]);
   };
   process.ErrorDataReceived+=delegate(object s,DataReceivedEventArgs e){if(e.Data!=null)lock(errors){if(errors.Length<6000)errors.AppendLine(e.Data);}};
   process.Start();process.BeginOutputReadLine();process.BeginErrorReadLine();process.WaitForExit();
   if(process.ExitCode!=0){
    string details=Path.Combine(folder,"setup-error.txt");
    try{File.WriteAllText(details,errors.ToString());}catch(IOException){}catch(UnauthorizedAccessException){}
    throw new IOException("Setup could not complete. Details: "+details+"\r\n\r\n"+errors.ToString());
   }
  }
  if(!File.Exists(receipt))throw new IOException("Setup did not return an installation receipt.");
  string application=Path.Combine((string)options[0],"INSTALL_VERSION");
  if(!File.Exists(Path.Combine(application,"bin\\amirahcocli.cmd")))throw new IOException("The installed launcher is missing.");
  worker.ReportProgress(100,"Installation complete.");args.Result=application;
 }
}
