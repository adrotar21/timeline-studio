# Real Windows, for disk.mjs: types into the real file window, holds files open the way other programs do, makes a small disk that fills up.
param([string]$do,[string]$a='',[string]$b='',[string]$c='')
$ErrorActionPreference='Stop'
function Ready{[Console]::Out.WriteLine('ready');[Console]::Out.Flush()}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type @'
using System;using System.Runtime.InteropServices;using System.Collections.Generic;using System.Text;
public static class Win{delegate bool P(IntPtr h,IntPtr l);[DllImport("user32.dll")]static extern bool EnumWindows(P p,IntPtr l);[DllImport("user32.dll")]static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
public static List<string> All(){var r=new List<string>();EnumWindows((h,l)=>{if(IsWindowVisible(h)){var c=new StringBuilder(200);var t=new StringBuilder(300);GetClassName(h,c,200);GetWindowText(h,t,300);r.Add(h.ToInt64()+"|"+c+"|"+t);}return true;},IntPtr.Zero);return r;}}
'@
$AE=[System.Windows.Automation.AutomationElement];$TS=[System.Windows.Automation.TreeScope]
function Cond($p,$v){New-Object System.Windows.Automation.PropertyCondition($p,$v)}
function Dialogs{[Win]::All()|?{$_ -match '^\d+\|#32770\|'}|%{$AE::FromHandle([IntPtr][int64]($_.Split('|')[0]))}}
function Press($el){($el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)).Invoke()}
switch($do){
  'windows'{[Win]::All()}
  # the real Save or Open window: put a path in and press its button. c=cancel presses Cancel
  'dialog'{
    for($i=0;$i -lt 60;$i++){
      foreach($d in @(Dialogs)){
        $box=$null;foreach($id in '1001','1148'){$n=$d.FindAll($TS::Descendants,(Cond $AE::AutomationIdProperty $id));foreach($x in $n){if($x.Current.ControlType -eq [System.Windows.Automation.ControlType]::Edit){$box=$x}}}
        if(-not $box){continue}
        if($b -eq 'cancel'){Press ($d.FindFirst($TS::Descendants,(Cond $AE::AutomationIdProperty '2')));'cancelled';exit}
        ($box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)).SetValue($a);Start-Sleep -Milliseconds 300
        $ok=$d.FindAll($TS::Descendants,(Cond $AE::AutomationIdProperty '1'))|?{$_.Current.ControlType -ne [System.Windows.Automation.ControlType]::Edit}|select -First 1
        Press $ok
        # "already exists, replace it?"
        for($k=0;$k -lt 12;$k++){Start-Sleep -Milliseconds 250;$yes=$null;foreach($e in @(Dialogs)){$yes=$e.FindFirst($TS::Descendants,(Cond $AE::AutomationIdProperty 'CommandButton_6'));if($yes){break}};if($yes){Press $yes;'replaced';exit};if(-not @(Dialogs).Count){break}}
        'ok';exit}
      Start-Sleep -Milliseconds 250}
    'no window: '+(([Win]::All()) -join ' ; ');exit 1}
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
