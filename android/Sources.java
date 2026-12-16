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
 static WebResourceResponse get(String address){
  try{
   URL u=new URL(address);
   if(!valid(u))throw new IOException();
   HttpURLConnection c=(HttpURLConnection)u.openConnection();
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(11000);c.setReadTimeout(18000);
   c.setRequestProperty("User-Agent","WitchManga/0.1 (contacto@covenantdevs.com)");
   if(c.getResponseCode()!=200){c.disconnect();throw new IOException();}
   String type=c.getContentType();
   boolean image=type!=null&&type.startsWith("image/")&&!type.contains("svg");
   Map<String,String> heads=new HashMap<>();
   heads.put("Cache-Control","no-store");heads.put("X-Content-Type-Options","nosniff");
   return new WebResourceResponse(image?type.split(";")[0]:"text/plain",image?null:"UTF-8",200,"OK",heads,c.getInputStream());
  }catch(Exception e){
   return new WebResourceResponse("text/plain","UTF-8",502,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
  }
 }
}
