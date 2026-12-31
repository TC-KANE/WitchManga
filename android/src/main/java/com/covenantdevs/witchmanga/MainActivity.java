package com.covenantdevs.witchmanga;
import android.app.Activity;
import android.graphics.ImageDecoder;
import android.graphics.Bitmap;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.util.Base64;
import java.io.*;

public final class MainActivity extends Activity {
 private WebView web;
 private boolean consumeResume(){
  boolean resume=getIntent().getBooleanExtra("resume",false);
  getIntent().removeExtra("resume");return resume;
 }
 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);setIntent(intent);
  if(intent.getBooleanExtra("resume",false))web.evaluateJavascript("if(window.resumeWitch&&WitchDevice.resumeRequested())window.resumeWitch()",null);
 }
 public static class YearProvider extends android.content.ContentProvider {
  public boolean onCreate(){return true;}
  public String getType(Uri uri){return "image/png";}
  private File resolve(Uri uri){
   String name=uri.getLastPathSegment();
   if(name==null||!name.matches("year-[a-f0-9-]{36}[.]png"))throw new IllegalArgumentException();
   return new File(getContext().getCacheDir(),name);
  }
  public android.os.ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
   if(!"r".equals(mode))throw new FileNotFoundException();
   return android.os.ParcelFileDescriptor.open(resolve(uri),android.os.ParcelFileDescriptor.MODE_READ_ONLY);
  }
  public android.database.Cursor query(Uri uri,String[] cols,String sel,String[] args,String order){
   File file=resolve(uri);
   if(cols==null)cols=new String[]{"_display_name","_size"};
   android.database.MatrixCursor cursor=new android.database.MatrixCursor(cols);
   android.database.MatrixCursor.RowBuilder row=cursor.newRow();
   for(String col:cols)row.add("_display_name".equals(col)?"Mi-lectura.png":"_size".equals(col)?Long.valueOf(file.length()):null);
   return cursor;
  }
  public int delete(Uri uri,String s,String[] args){return 0;}
  public int update(Uri uri,android.content.ContentValues v,String s,String[] args){return 0;}
  public Uri insert(Uri uri,android.content.ContentValues v){return null;}
 }
 public final class WitchDevice {
  @JavascriptInterface public boolean pickAvatar(){
   if(android.os.Build.VERSION.SDK_INT<28)return false;
   runOnUiThread(()->{
    try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),702);}
    catch(Exception ex){web.evaluateJavascript("window.avatarReady?.(false)",null);}
   });
   return true;
  }
  @JavascriptInterface public boolean shareYear(String png,String text){
   try{
    if(png.length()>8000000||text.length()>1024)return false;
    File dir=getCacheDir();
    File[] stale=dir.listFiles((base,name)->name.startsWith("year-")&&name.endsWith(".png"));
    if(stale!=null)for(File f:stale)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
    File image=new File(dir,"year-"+java.util.UUID.randomUUID()+".png");
    try(FileOutputStream out=new FileOutputStream(image)){out.write(Base64.decode(png,Base64.DEFAULT));}
    Uri uri=Uri.parse("content://"+getPackageName()+".year/"+image.getName());
    Intent send=new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM,uri).putExtra(Intent.EXTRA_TEXT,text);
    send.setClipData(android.content.ClipData.newUri(getContentResolver(),"Mi año de lectura",uri));
    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    runOnUiThread(()->{try{startActivity(Intent.createChooser(send,"Compartir mi año de lectura"));}catch(Exception e){notifyUser("No se pudo compartir.");}});
    return true;
   }catch(Exception e){return false;}
  }
  @JavascriptInterface public void readingWidget(String title,String detail,int progress){
   readingWidgetArtwork(title,detail,progress,"");
  }
  @JavascriptInterface public void readingWidgetArtwork(String title,String detail,int progress,String artwork){
   if(title==null)title=""; if(detail==null)detail="";
   progress=Math.max(0,Math.min(100,progress));
   if(title.isEmpty()||artwork==null||artwork.length()>150000)artwork="";
   android.content.Context ctx=MainActivity.this.getApplicationContext();
   android.appwidget.AppWidgetManager manager=android.appwidget.AppWidgetManager.getInstance(ctx);
   ctx.getSharedPreferences("reading",0).edit().putString("title",title).putString("detail",detail).putInt("percent",progress).putString("artwork",artwork).apply();
   for(ResumeWidget provider:new ResumeWidget[]{new ResumeWidget(),new ReadingCard()}){
    int[] ids=manager.getAppWidgetIds(new android.content.ComponentName(ctx,provider.getClass()));
    if(ids.length>0)provider.onUpdate(ctx,manager,ids);
   }
  }
  @JavascriptInterface public boolean resumeRequested(){return consumeResume();}
  @JavascriptInterface public void updates(){
   runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/TC-KANE/WitchManga/releases/latest")));}catch(Exception ignored){notifyUser("No hay navegador disponible.");}});
  }
  @JavascriptInterface public boolean canVerify(){return getSystemService(android.app.KeyguardManager.class).isDeviceSecure();}
  @JavascriptInterface public void verify(){
   runOnUiThread(()->{try{
    Intent prompt=getSystemService(android.app.KeyguardManager.class).createConfirmDeviceCredentialIntent("WitchManga","Desbloquear perfil");
    if(prompt!=null)startActivityForResult(prompt,701);
   }catch(Exception ignored){notifyUser("Usá el PIN de tu perfil.");}});
  }
 }
 public static class ReadingCard extends ResumeWidget {}
 public static class ResumeWidget extends android.appwidget.AppWidgetProvider {
  @Override public void onUpdate(android.content.Context ctx,android.appwidget.AppWidgetManager manager,int[] ids){
   android.widget.RemoteViews views=new android.widget.RemoteViews(ctx.getPackageName(),ctx.getResources().getIdentifier(this instanceof ReadingCard?"reading_widget":"resume_widget","layout",ctx.getPackageName()));
   Intent intent=new Intent(ctx,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("resume",true);
   views.setOnClickPendingIntent(android.R.id.text1,android.app.PendingIntent.getActivity(ctx,72,intent,android.app.PendingIntent.FLAG_IMMUTABLE|android.app.PendingIntent.FLAG_UPDATE_CURRENT));
   android.content.SharedPreferences prefs=ctx.getSharedPreferences("reading",0);
   String title=prefs.getString("title","");
   int progress=prefs.getInt("percent",0);
   views.setTextViewText(android.R.id.title,title.isEmpty()?"Seguir leyendo":title);
   int artId=ctx.getResources().getIdentifier("widget_art","id",ctx.getPackageName());
   views.setImageViewResource(artId,ctx.getResources().getIdentifier("open_book","drawable",ctx.getPackageName()));
   String artwork=prefs.getString("artwork","");
   if(!title.isEmpty()&&!artwork.isEmpty())try{
    byte[] bytes=android.util.Base64.decode(artwork,android.util.Base64.DEFAULT);
    android.graphics.Bitmap bitmap=android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length);
    if(bitmap!=null)views.setImageViewBitmap(artId,bitmap);
   }catch(Exception ignored){}
   views.setTextViewText(android.R.id.text2,"WitchManga");
   if(this instanceof ReadingCard){
    views.setTextViewText(android.R.id.summary,title.isEmpty()?"Abrir WitchManga":prefs.getString("detail","")+" · "+progress+"%");
    views.setProgressBar(android.R.id.progress,100,progress,false);
   }else if(!title.isEmpty())views.setTextViewText(android.R.id.text2,"WitchManga · "+progress+"%");
   manager.updateAppWidget(ids,views);
  }
 }

 private ValueCallback<Uri[]> picker;

 private final StringBuilder journal=new StringBuilder();
 private static final String HOME="https://appassets.androidplatform.net/WitchManga.html";
 public final class DeviceBooks {
  @JavascriptInterface public boolean wifi(){
   android.net.ConnectivityManager m=getSystemService(android.net.ConnectivityManager.class);
   android.net.NetworkCapabilities c=m.getNetworkCapabilities(m.getActiveNetwork());
   return c!=null && c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)
    && !c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR)
    && c.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
  }
  @JavascriptInterface public void alerts(){
   if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
    runOnUiThread(()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},31));
  }
  @JavascriptInterface public void chapter(String title,String label){
   android.app.NotificationManager m=getSystemService(android.app.NotificationManager.class);
   m.createNotificationChannel(new android.app.NotificationChannel("news","Nuevos capítulos",android.app.NotificationManager.IMPORTANCE_DEFAULT));
   if(!m.areNotificationsEnabled())return;
   if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)return;
   android.app.PendingIntent target=android.app.PendingIntent.getActivity(MainActivity.this,0,new Intent(MainActivity.this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),android.app.PendingIntent.FLAG_IMMUTABLE);
   m.notify(title.hashCode(),new android.app.Notification.Builder(MainActivity.this,"news").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(label).setAutoCancel(true).setContentIntent(target).build());
  }
  @JavascriptInterface public void visit(String href){
   Uri uri=Uri.parse(href);
   if("https".equals(uri.getScheme())&&uri.getHost()!=null)runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){notifyUser("No se encontró navegador.");}});
  }
  // Browser-managed Custom Tab: no injected JavaScript, local bridge, custom
  // headers, or copying of cookies. The site controls its own reading session.
  @JavascriptInterface public void siteViewer(String href){
   Uri uri=Uri.parse(href);
   if(!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null||uri.getPort()!=-1||!uri.getHost().matches("[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}")||href.length()>8192)return;
   runOnUiThread(()->{
    try{
     Intent intent=new Intent(Intent.ACTION_VIEW,uri);
     intent.addCategory(Intent.CATEGORY_BROWSABLE);
     Bundle extras=new Bundle();
     extras.putBinder("android.support.customtabs.extra.SESSION",null);
     extras.putInt("android.support.customtabs.extra.TOOLBAR_COLOR",0xff181b22);
     extras.putInt("android.support.customtabs.extra.TITLE_VISIBILITY",1);
     intent.putExtras(extras);
     startActivity(intent);
    }catch(Exception ignored){notifyUser("No se encontró navegador.");}
   });
  }
 }
 // Library copies use only content hashes as names.
 public final class ReaderFiles {
  private File file(String key) throws IOException {
   if(!key.matches("[a-f0-9]{64}(\\.jpg)?"))throw new IOException();
   return new File(getFilesDir(),key);
  }
  @JavascriptInterface public synchronized void backup(String data,boolean reset,boolean finish){
   if(reset)journal.setLength(0);
   if(journal.length()+data.length()>12000000)return;
   journal.append(data);
   if(finish)runOnUiThread(()->{
    Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"WitchManga.json");
    try{startActivityForResult(save,11);}catch(Exception ex){notifyUser("No se pudo abrir el selector.");}
   });
  }
  @JavascriptInterface public boolean start(String key){
   try(FileOutputStream out=new FileOutputStream(file(key))){out.flush();return true;}catch(IOException ex){return false;}
  }
  @JavascriptInterface public boolean append(String key,String data){
   try(FileOutputStream out=new FileOutputStream(file(key),true)){out.write(Base64.decode(data,Base64.NO_WRAP));return true;}catch(Exception ex){return false;}
  }
  @JavascriptInterface public long size(String key){
   try{File f=file(key);return f.exists()?f.length():-1;}catch(IOException ex){return -1;}
  }
  @JavascriptInterface public String chunk(String key,int start){
   try(RandomAccessFile f=new RandomAccessFile(file(key),"r")){
    f.seek(start);byte[] bytes=new byte[(int)Math.min(65536,f.length()-start)];f.readFully(bytes);
    return Base64.encodeToString(bytes,Base64.NO_WRAP);
   }catch(Exception ex){return "";}
  }
  @JavascriptInterface public void remove(String key){try{file(key).delete();}catch(IOException ignored){}}
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state);web=new WebView(this);
  web.setBackgroundColor(0xff0a0908);
  android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
  frame.setBackgroundColor(0xff0a0908);
  frame.addView(web,new android.widget.FrameLayout.LayoutParams(-1,-1));
  frame.setOnApplyWindowInsetsListener((v,insets)->{
   v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
   return insets.consumeSystemWindowInsets();
  });
  setContentView(frame);
  frame.requestApplyInsets();
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);
  s.setCacheMode(WebSettings.LOAD_NO_CACHE);
  web.addJavascriptInterface(new DeviceBooks(),"DeviceBooks");
  web.addJavascriptInterface(new WitchDevice(),"WitchDevice");
  web.addJavascriptInterface(new ReaderFiles(),"ReaderFiles");
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
   @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
    if(req.getUrl().toString().startsWith("https://appassets.androidplatform.net/remote?url="))return Sources.get(req.getUrl().getQueryParameter("url"),false,"1".equals(req.getUrl().getQueryParameter("image")));
    if(req.getUrl().toString().startsWith("https://appassets.androidplatform.net/web?url="))return Sources.get(req.getUrl().getQueryParameter("url"),true,"1".equals(req.getUrl().getQueryParameter("image")));
    try{if(HOME.equals(req.getUrl().toString()))return new WebResourceResponse("text/html","utf-8",getAssets().open("WitchManga.html"));}catch(IOException ignored){}
    return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(picker!=null)picker.onReceiveValue(null);
    picker=cb;
    try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(java.util.Arrays.toString(params.getAcceptTypes()).contains("image/")?"image/*":"application/json"),12);}
    catch(Exception ex){picker=null;cb.onReceiveValue(null);}
    return true;
   }
  });
  web.loadUrl(HOME);
 }
 private void notifyUser(String text){android.widget.Toast.makeText(this,text,android.widget.Toast.LENGTH_LONG).show();}
 @Override protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==702){
   Uri photo=result==RESULT_OK&&data!=null?data.getData():null;
   if(photo==null||!"content".equals(photo.getScheme())){web.evaluateJavascript("window.avatarReady?.(null)",null);return;}
   new Thread(()->{
    String value="false";
    try{
     Bitmap bitmap=ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(),photo),(decoder,info,src)->{
      int w=info.getSize().getWidth(),h=info.getSize().getHeight();
      int sample=Math.max(1,Math.max(w,h)/2048);
      decoder.setTargetSampleSize(sample);decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
     });
     ByteArrayOutputStream bytes=new ByteArrayOutputStream();
     Bitmap thumb=android.media.ThumbnailUtils.extractThumbnail(bitmap,320,320);
     thumb.compress(Bitmap.CompressFormat.PNG,100,bytes);
     value="'data:image/png;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP)+"'";
    }catch(Exception | OutOfMemoryError ignored){}
    String js="window.avatarReady?.("+value+")";
    runOnUiThread(()->web.evaluateJavascript(js,null));
   }).start();return;
  }
  if(code==701){if(result==RESULT_OK)web.evaluateJavascript("window.witchUnlock?.()",null);return;}

  if(code==12&&picker!=null){
   Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
   picker.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);picker=null;return;
  }
  if(code==11){
   if(result==RESULT_OK&&data!=null&&data.getData()!=null){
    try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
     out.write(journal.toString().getBytes("UTF-8"));out.flush();notifyUser("Copia guardada.");
    }catch(Exception ex){notifyUser("No se pudo guardar la copia.");}
   }
   journal.setLength(0);return;
  }
 }
 @Override public void onBackPressed(){web.evaluateJavascript("!!(window.readerBack && window.readerBack())",result->{if(!"true".equals(result))finish();});}
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
