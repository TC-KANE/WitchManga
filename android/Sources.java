package com.covenantdevs.witchmanga;
import java.io.*;
import android.webkit.WebResourceResponse;
import java.net.*;
import java.util.*;

final class Sources {
 static boolean valid(URL u){
  String h=u.getHost().toLowerCase(Locale.ROOT);
  if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1||u.toString().contains("\\"))return false;
  return h.equals("olympusxyz.com")||h.equals("img.imolbl1.site")||h.equals("api.mangadex.org")||h.equals("uploads.mangadex.org")||h.equals("uploads.mangadex.network")||h.endsWith(".mangadex.network")||h.equals("www.peppercarrot.com")||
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
 static WebResourceResponse get(String address,boolean web){
  try{
   URL u=new URL(address);
   for(int hop=0;hop<=3;hop++){
   if(web?!publicWeb(u):!valid(u))throw new IOException();
   HttpURLConnection c=(HttpURLConnection)(web?u.openConnection(Proxy.NO_PROXY):u.openConnection());
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(11000);c.setReadTimeout(18000);
   c.setRequestProperty("User-Agent","WitchManga/0.3 (contacto@covenantdevs.com)");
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
   Map<String,String> heads=new HashMap<>();
   heads.put("X-Reader-URL",u.toURI().toASCIIString());heads.put("Cache-Control","no-store");heads.put("X-Content-Type-Options","nosniff");
   return new WebResourceResponse(image?type.split(";")[0]:"text/plain",image?null:"UTF-8",200,"OK",heads,c.getInputStream());
   }
   throw new IOException();
  }catch(Exception e){
   return new WebResourceResponse("text/plain","UTF-8",502,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
  }
 }
}
