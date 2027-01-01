# Real Windows, for disk.mjs: types into the real file window, holds files open the way other programs do, makes a small disk that fills up.
param([string]$do,[string]$a='',[string]$b='',[string]$c='')
$ErrorActionPreference='Stop'
function Ready{[Console]::Out.WriteLine('ready');[Console]::Out.Flush()}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type @'
using System;using System.Runtime.InteropServices;using System.Collections.Generic;using System.Text;
public static class Win{delegate bool P(IntPtr h,IntPtr l);[DllImport("user32.dll")]static extern bool EnumWindows(P p,IntPtr l);[DllImport("user32.dll")]static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,P f,IntPtr l);[DllImport("user32.dll")]static extern int GetDlgCtrlID(IntPtr h);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,string l);[DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,int m,IntPtr w,IntPtr l);[DllImport("user32.dll")]static extern IntPtr GetDlgItem(IntPtr h,int id);[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
public static List<string> Kids(IntPtr p){var r=new List<string>();EnumChildWindows(p,(h,l)=>{var c=new StringBuilder(200);var t=new StringBuilder(300);GetClassName(h,c,200);GetWindowText(h,t,300);r.Add(h.ToInt64()+"|"+c+"|"+GetDlgCtrlID(h)+"|"+IsWindowVisible(h)+"|"+t);return true;},IntPtr.Zero);return r;}
[DllImport("user32.dll",EntryPoint="SendMessageW",CharSet=CharSet.Unicode)]static extern IntPtr Send(IntPtr h,int m,IntPtr w,IntPtr l);[DllImport("user32.dll",EntryPoint="SendMessageW",CharSet=CharSet.Unicode)]static extern IntPtr Get(IntPtr h,int m,IntPtr w,StringBuilder l);
[DllImport("user32.dll")]static extern bool IsWindow(IntPtr h);public static bool There(IntPtr h){return IsWindow(h)&&IsWindowVisible(h);}
/* select what is there and type over it, letter by letter, as a person does */
public static void Text(IntPtr h,string s){Send(h,0x00B1,IntPtr.Zero,new IntPtr(-1));foreach(char c in s)Send(h,0x0102,new IntPtr(c),IntPtr.Zero);}
public static string Read(IntPtr h){var b=new StringBuilder(600);Get(h,0x000D,new IntPtr(600),b);return b.ToString();}
public static void Command(IntPtr d,int id){PostMessage(d,0x0111,new IntPtr(id),GetDlgItem(d,id));}
public static List<string> All(){var r=new List<string>();EnumWindows((h,l)=>{if(IsWindowVisible(h)){var c=new StringBuilder(200);var t=new StringBuilder(300);GetClassName(h,c,200);GetWindowText(h,t,300);r.Add(h.ToInt64()+"|"+c+"|"+t);}return true;},IntPtr.Zero);return r;}}
'@
$AE=[System.Windows.Automation.AutomationElement];$TS=[System.Windows.Automation.TreeScope]
function Cond($p,$v){New-Object System.Windows.Automation.PropertyCondition($p,$v)}
function Press($el){($el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)).Invoke()}
switch($do){
  'windows'{[Win]::All()}
  # the real Save or Open window: put a path in and press its button. c=cancel presses Cancel
  'dialog'{
    $seen=''
    for($i=0;$i -lt 60;$i++){
      foreach($w in @([Win]::All()|?{$_ -match '^\d+\|#32770\|'})){
        $h=[IntPtr][int64]($w.Split('|')[0]);$kids=@([Win]::Kids($h));$seen=$w+' has '+($kids -join ' , ')
        $box=$kids|?{$_ -match '^\d+\|Edit\|(1001|1148)\|True'}|select -First 1
        if(-not $box){continue}
        if($b -eq 'cancel'){[Win]::Command($h,2);'cancelled';exit}
        Start-Sleep -Milliseconds 400;$edit=[IntPtr][int64]($box.Split('|')[0]);[Win]::Text($edit,$a);Start-Sleep -Milliseconds 300;$in=[Win]::Read($edit);if($in -ne $a){'typed, but it holds: '+$in;exit 1};[Win]::Command($h,1)
        # "already exists, replace it?"
        for($k=0;$k -lt 24;$k++){Start-Sleep -Milliseconds 250
          $ask=[Win]::All()|?{$_ -match '^\d+\|#32770\|.*(Confirm|Save As|Replace)'}|?{[int64]($_.Split('|')[0]) -ne $h.ToInt64()}|select -First 1
          if($ask){$q=[IntPtr][int64]($ask.Split('|')[0]);[void][Win]::SetForegroundWindow($q);Start-Sleep -Milliseconds 300
            $yes=$null;foreach($x in $AE::FromHandle($q).FindAll($TS::Descendants,(Cond $AE::NameProperty 'Yes'))){$n=$null;if($x.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$n)){$yes=$n;break}}
            if($yes){$yes.Invoke()}else{(New-Object -ComObject WScript.Shell).SendKeys('%y')}
            for($m=0;$m -lt 20;$m++){Start-Sleep -Milliseconds 200;if(-not [Win]::There($h)){'replaced';exit}};'question stays: '+$ask;exit 1}
          if(-not [Win]::There($h)){break}}
        if([Win]::There($h)){'window stays: '+$seen;exit 1}
        'ok';exit}
      Start-Sleep -Milliseconds 250}
    'no window: '+$seen+' ; '+(([Win]::All()) -join ' ; ');exit 1}
  # a button in the browser's own frame, such as its question about changing a file
  'button'{
    for($i=0;$i -lt 40;$i++){
      foreach($w in [Win]::All()|?{$_ -match '^\d+\|Chrome_WidgetWin_1\|'}){
        $r=$AE::FromHandle([IntPtr][int64]($w.Split('|')[0]))
        foreach($x in $r.FindAll($TS::Descendants,(Cond $AE::ControlTypeProperty ([System.Windows.Automation.ControlType]::Button)))){if($x.Current.Name -match $a){$n=$x.Current.Name;Press $x;"pressed $n";exit}}}
      Start-Sleep -Milliseconds 300}
    'no button';exit 1}
  # another program has the file open. b: what others may still do with it (None, Read, ReadWrite, ReadWrite+Delete). c: for how long, in ms
  'hold'{$s=[IO.FileShare]0;foreach($x in $b.Split('+')){$s=$s -bor [IO.FileShare]::$x};$f=[IO.File]::Open($a,'Open','Read',$s);Ready;Start-Sleep -Milliseconds ([int]$c);$f.Close();'let go'}
  'touch'{(Get-Item -LiteralPath $a).LastWriteTime=(Get-Date).AddMinutes([int]$b);'ok'}
  'readonly'{Set-ItemProperty -LiteralPath $a -Name IsReadOnly -Value ($b -eq 'on');'ok'}
  # files that cloud programs keep online carry this mark
  'mark'{attrib $b $a;(attrib $a)}
  # a small disk of its own: a = file, b = letter
  'disk'{$s="create vdisk file=`"$a`" maximum=12 type=fixed`nselect vdisk file=`"$a`"`nattach vdisk`ncreate partition primary`nformat fs=fat label=SMALL quick`nassign letter=$b`n";$f="$a.txt";Set-Content $f $s -Encoding ascii;diskpart /s $f}
  'undisk'{$s="select vdisk file=`"$a`"`ndetach vdisk`n";$f="$a.out.txt";Set-Content $f $s -Encoding ascii;diskpart /s $f}
  default{throw "unknown: $do"}
}
