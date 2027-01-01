package com.covenantdevs.witchmanga;
import java.io.*;
import android.webkit.WebResourceResponse;
import java.net.*;
import java.util.*;

final class Sources {
 static boolean valid(URL u){
  String h=u.getHost().toLowerCase(Locale.ROOT);
  if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1||u.toString().contains("\\"))return false;
  return h.equals("olympusxyz.com")||h.equals("img.imolbl1.site")||h.equals("www.peppercarrot.com")||
   (h.equals("www.webtoons.com")&&u.getPath().endsWith("/rss"))||
   (h.equals("raw.githubusercontent.com")&&u.getPath().equals("/TC-KANE/WitchManga/main/sources.json"));
 }
 static boolean publicWeb(URL u)throws IOException {
  String h=u.getHost().toLowerCase(Locale.ROOT);
  if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1||
     !h.matches("[a-z0-9.-]+[.][a-z]{2,}")||h.endsWith(".local")||h.endsWith(".localhost")||
     u.toString().contains("\\")||u.toString().length()>8192)return false;
  for(InetAddress ip:InetAddress.getAllByName(h)){
   if(ip.isAnyLocalAddress()||ip.isLoopbackAddress()||ip.isLinkLocalAddress()||ip.isSiteLocalAddress()||ip.isMulticastAddress())return false;
   byte[] a=ip.getAddress();
   int x=a[0]&255,y=a[1]&255;
   if(a.length==16){
    if((x&224)!=32||(x==32&&y==2))return false;
   }else if(x==0||x>=224||(x==100&&y>=64&&y<=127)||(x==198&&(y==18||y==19)))return false;
  }
  return true;
 }
 static InputStream bounded(HttpURLConnection c,int limit)throws IOException {
  return new FilterInputStream(c.getInputStream()){
   private long used;
   private void count(long size)throws IOException {if(size>0&&(used+=size)>limit)throw new IOException("Response too large");}
   @Override public int read()throws IOException {int value=in.read();if(value!=-1)count(1);return value;}
   @Override public int read(byte[] b,int off,int len)throws IOException {int n=in.read(b,off,len);count(n);return n;}
   @Override public long skip(long n)throws IOException {long skipped=in.skip(n);count(skipped);return skipped;}
   @Override public void close()throws IOException {try{super.close();}finally{c.disconnect();}}
  };
 }
 // Only image responses already received by the reader are recorded.
 static final Map<String,long[]> imageStatuses=new LinkedHashMap<>();
 static synchronized void noteImageStatus(String address,int code){
  if(address==null)return;
  if(imageStatuses.size()>=128)imageStatuses.remove(imageStatuses.keySet().iterator().next());
  imageStatuses.put(address,new long[]{System.currentTimeMillis(),code});
 }
 static synchronized int imageStatus(String address,double started){
  long[] record=imageStatuses.get(address);
  return record!=null&&record[0]>=started-5&&System.currentTimeMillis()-record[0]<30000?(int)record[1]:0;
 }
 static String raster(byte[] b){
  if(b.length<12)return null;
  if((b[0]&255)==255&&(b[1]&255)==216&&(b[2]&255)==255)return "image/jpeg";
  if((b[0]&255)==137&&b[1]=='P'&&b[2]=='N'&&b[3]=='G'&&b[4]==13&&b[5]==10&&b[6]==26&&b[7]==10)return "image/png";
  String prefix=new String(b,java.nio.charset.StandardCharsets.ISO_8859_1);
  if(prefix.startsWith("GIF87a")||prefix.startsWith("GIF89a"))return "image/gif";
  if(prefix.startsWith("RIFF")&&prefix.substring(8,12).equals("WEBP"))return "image/webp";
  if(prefix.substring(4,8).equals("ftyp")&&(prefix.substring(8,12).equals("avif")||prefix.substring(8,12).equals("avis")))return "image/avif";
  if(prefix.startsWith("BM"))return "image/bmp";
  return null;
 }
 static WebResourceResponse imageResponse(String address,URL u,HttpURLConnection c,int limit,Map<String,String> heads)throws IOException{
  PushbackInputStream in=new PushbackInputStream(bounded(c,limit),16);
  byte[] prefix=new byte[16];int count=0,n;
  try{
   while(count<prefix.length&&(n=in.read(prefix,count,prefix.length-count))>0)count+=n;
   String type=raster(Arrays.copyOf(prefix,count));
   if(type==null){in.close();return new WebResourceResponse("text/plain","UTF-8",415,"Not a raster image",null,new ByteArrayInputStream(new byte[0]));}
   in.unread(prefix,0,count);
   return new WebResourceResponse(type,null,200,"OK",heads,in);
  }catch(IOException e){in.close();throw e;}
 }
 static WebResourceResponse request(String address,boolean web,boolean readingImage){
  WebResourceResponse response=get(address,web,readingImage);
  if(readingImage)noteImageStatus(address,response.getStatusCode());
  return response;
 }
 static WebResourceResponse get(String address,boolean web,boolean readingImage){
  try{
   URL u=new URL(address);
   for(int hop=0;hop<=3;hop++){
   if(web?!publicWeb(u):!valid(u))throw new IOException();
   HttpURLConnection c=(HttpURLConnection)(web?u.openConnection(Proxy.NO_PROXY):u.openConnection());
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(11000);c.setReadTimeout(18000);
   c.setRequestProperty("User-Agent","WitchManga/2.2.10 (contacto@covenantdevs.com)");
   if("api.manhwaweb.com".equals(u.getHost()))c.setRequestProperty("Accept","application/json");
   if(readingImage)c.setRequestProperty("Accept","image/avif,image/webp,image/png,image/jpeg,image/gif,image/bmp,*/*;q=0.1");
   int code=c.getResponseCode();
   if(code!=200){
    String next=c.getHeaderField("Location");c.disconnect();
    if((code==301||code==302||code==303||code==307||code==308)&&next!=null){
     u=new URL(u,next);continue;
    }
    if(code>=400&&code<=599)return new WebResourceResponse("text/plain","UTF-8",code,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
    throw new IOException();
   }
   String type=c.getContentType();
   boolean image=type!=null&&type.startsWith("image/")&&!type.contains("svg");
   int limit=(readingImage||image)?32*1024*1024:8*1024*1024;
   if(c.getContentLengthLong()>limit){c.disconnect();return new WebResourceResponse("text/plain","UTF-8",413,"Response too large",null,new ByteArrayInputStream(new byte[0]));}
   Map<String,String> heads=new HashMap<>();
   heads.put("X-Reader-URL",u.toURI().toASCIIString());heads.put("Cache-Control","no-store");heads.put("X-Content-Type-Options","nosniff");
   if(readingImage)return imageResponse(address,u,c,limit,heads);
   return new WebResourceResponse(image?type.split(";")[0]:"text/plain",image?null:"UTF-8",200,"OK",heads,bounded(c,limit));
   }
   throw new IOException();
  }catch(Exception e){
   return new WebResourceResponse("text/plain","UTF-8",502,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
  }
 }
}
