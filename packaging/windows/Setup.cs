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
 readonly Button back=new Button(),next=new Button(),cancel=new Button();
 readonly CheckBox accept=new CheckBox(),desktop=new CheckBox(),menu=new CheckBox(),launch=new CheckBox();
 readonly TextBox location=new TextBox(),license=new TextBox();
 readonly TextBox failureDetails=new TextBox();
 readonly Label pathError=new Label(),status=new Label();
 readonly ProgressBar progress=new ProgressBar();
 readonly BackgroundWorker worker=new BackgroundWorker();
 int step;
 bool busy,installed;
 string applicationPath;
 internal int ExitCode {get;private set;}
 internal SetupWizard() {
  Text="AmirahCo CLI Setup";Name="SetupWizard";
  Font=new Font("Segoe UI",10);AutoScaleMode=AutoScaleMode.Font;
  ClientSize=new Size(720,560);MinimumSize=Size;MaximumSize=Size;
  FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;StartPosition=FormStartPosition.CenterScreen;
  Icon=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
  var header=new Panel{Dock=DockStyle.Top,Height=86,BackColor=Color.FromArgb(0,75,55)};
  var brand=new Label{Text="AmirahCo CLI",ForeColor=Color.White,Font=new Font(Font.FontFamily,19,FontStyle.Bold),AutoSize=true,Location=new Point(24,16)};
  header.Controls.Add(brand);
  header.Controls.Add(new Label{Text="Windows setup  ·  INSTALL_VERSION",ForeColor=Color.White,AutoSize=true,Location=new Point(27,53)});
  var footer=new Panel{Dock=DockStyle.Bottom,Height=66,BackColor=SystemColors.Control};
  back.Text="&Back";back.Name="Back";back.SetBounds(374,17,100,33);
  next.Name="Next";next.SetBounds(482,17,100,33);
  cancel.Text="Cancel";cancel.Name="CancelSetup";cancel.SetBounds(590,17,100,33);
  footer.Controls.AddRange(new Control[]{back,next,cancel});
  var body=new Panel{Dock=DockStyle.Fill,Padding=new Padding(26,18,26,12),BackColor=Color.White};
  title.Dock=DockStyle.Top;title.Height=40;title.Font=new Font(Font.FontFamily,15,FontStyle.Bold);
  page.Dock=DockStyle.Fill;page.AutoScroll=true;
  body.Controls.Add(page);body.Controls.Add(title);
  Controls.Add(body);Controls.Add(footer);Controls.Add(header);
  back.Click+=delegate{ShowStep(step==6?2:step-1);};
  next.Click+=delegate{Advance();};cancel.Click+=delegate{Close();};
  FormClosing+=delegate(object sender,FormClosingEventArgs e){if(busy)e.Cancel=true;};
  AcceptButton=next;CancelButton=cancel;
  accept.Name="AcceptLicense";accept.Text="I &accept the license terms shown above.";accept.AutoSize=true;
  accept.CheckedChanged+=delegate{if(step==1)next.Enabled=accept.Checked;};
  license.Name="LicenseNotices";license.Multiline=true;license.ReadOnly=true;license.ScrollBars=ScrollBars.Vertical;
  license.BackColor=Color.White;license.TabStop=true;
  using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("AmirahCo.licenses.txt")){
   if(stream==null)throw new IOException("Setup license notices are missing. Obtain an intact installer.");
   using(var reader=new StreamReader(stream))license.Text=reader.ReadToEnd().Replace("\r\n","\n").Replace("\n",Environment.NewLine);
  }
  location.Name="InstallLocation";location.Text=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs\\AmirahCo CLI");
  location.TextChanged+=delegate{pathError.Text="";};
  desktop.Name="DesktopShortcut";desktop.Text="Create a &Desktop shortcut";desktop.Checked=true;desktop.AutoSize=true;
  menu.Name="StartMenuShortcut";menu.Text="Create a &Start menu shortcut";menu.Checked=true;menu.AutoSize=true;
  launch.Name="LaunchAfterSetup";launch.Text="&Launch AmirahCo CLI";launch.Checked=true;launch.AutoSize=true;
  worker.WorkerReportsProgress=true;
  worker.DoWork+=Install;
  worker.ProgressChanged+=delegate(object sender,ProgressChangedEventArgs e){progress.Value=Math.Max(0,Math.Min(100,e.ProgressPercentage));status.Text=(string)e.UserState;};
  worker.RunWorkerCompleted+=delegate(object sender,RunWorkerCompletedEventArgs e){
   busy=false;
   if(e.Error!=null){ExitCode=1;ShowStep(6);failureDetails.Text="Setup did not finish. Your profiles and projects were not reset.\r\n\r\n"+e.Error.Message;}
   else{ExitCode=0;applicationPath=(string)e.Result;installed=true;ShowStep(5);}
  };
  ShowStep(0);
 }
 Label Description(string text,int y,int height){
  var label=new Label{Text=text,UseMnemonic=false,Location=new Point(0,y),Size=new Size(650,height)};page.Controls.Add(label);return label;
 }
 void ShowStep(int value){
  step=value;page.Controls.Clear();page.AutoScrollPosition=Point.Empty;
  back.Enabled=step>0&&step<4||step==6;next.Enabled=true;cancel.Enabled=true;
  next.Text=step==3?"&Install":step==5?"&Finish":"&Next >";
  switch(step){
   case 0:
    title.Text="Welcome to AmirahCo CLI Setup";
    Description("Plan projects and build with AI agents from your terminal.",12,42);
    Description("Setup will install AmirahCo CLI for your Windows account. You can choose its location and shortcuts. Administrator access is not required for the default location.",65,80);
    Description("Existing profiles, sessions, projects and unfinished work will be kept.\r\n\r\nChoose Next to continue, or Cancel to exit without installing.",160,100);break;
   case 1:
    title.Text="License and notices";
    license.SetBounds(0,0,650,225);accept.Location=new Point(0,239);
    page.Controls.Add(license);page.Controls.Add(accept);
    Description("Hosted API access has separate approval and service terms. Installing does not grant API access.",278,55);
    next.Enabled=accept.Checked;break;
   case 2:
    title.Text="Choose install location";
    Description("Choose a folder for the application. Your profiles and project data stay in their existing locations.",0,56);
    var label=new Label{Text="Application &folder:",AutoSize=true,Location=new Point(0,65)};
    location.SetBounds(0,93,530,30);
    var browse=new Button{Text="B&rowse…",Name="Browse",Location=new Point(542,91),Size=new Size(108,33)};
    browse.Click+=delegate{using(var dialog=new FolderBrowserDialog()){dialog.Description="Choose the AmirahCo CLI installation folder";dialog.SelectedPath=location.Text;if(dialog.ShowDialog(this)==DialogResult.OK)location.Text=dialog.SelectedPath;}};
    pathError.Name="LocationError";pathError.SetBounds(0,135,650,70);pathError.ForeColor=Color.FromArgb(160,0,0);
    page.Controls.AddRange(new Control[]{label,location,browse,pathError});
    Description("Each version is installed in its own folder. Existing versions are kept for recovery.",223,70);break;
   case 3:
    title.Text="Choose shortcuts";
    Description("Choose where you want to find AmirahCo CLI. Unchecked options leave any existing shortcuts unchanged.",0,60);
    desktop.Location=new Point(0,82);menu.Location=new Point(0,124);page.Controls.AddRange(new Control[]{desktop,menu});
    Description("Install to:\r\n"+location.Text,182,80);
    Description("Choose Install to begin. No API key is needed for installation.",277,55);break;
   case 4:
    title.Text="Installing AmirahCo CLI";back.Enabled=false;next.Enabled=false;cancel.Enabled=false;
    Description("Please wait while setup verifies and installs the application.",0,50);
    progress.Name="InstallProgress";progress.SetBounds(0,72,650,27);progress.Value=0;
    status.Name="InstallStatus";status.SetBounds(0,121,650,150);status.Text="Preparing setup…";
    page.Controls.AddRange(new Control[]{progress,status});
    Description("Keep this window open until setup finishes.",284,45);break;
   case 5:
    title.Text="AmirahCo CLI is installed";back.Enabled=false;cancel.Visible=false;
    Description("Setup is complete. You can now open AmirahCo CLI.",5,55);
    Description("Application folder:\r\n"+applicationPath,75,85);
    Description("Use your own compatible API key, or sign in to request manually approved tester access.",176,65);
    launch.Location=new Point(0,267);page.Controls.Add(launch);break;
   case 6:
    title.Text="Installation could not finish";next.Enabled=false;
    failureDetails.Name="InstallStatus";failureDetails.Multiline=true;failureDetails.ReadOnly=true;failureDetails.ScrollBars=ScrollBars.Vertical;failureDetails.BackColor=Color.White;failureDetails.SetBounds(0,8,650,243);page.Controls.Add(failureDetails);
    Description("Choose Back to check the location and try again, or Cancel to exit. No retry happens automatically.",264,65);break;
  }
 }
 void Advance(){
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
