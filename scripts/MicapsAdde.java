import edu.wisc.ssec.mcidas.*;
import java.net.URL;
import java.util.Base64;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
public class MicapsAdde {
 public static void main(String[] args) throws Exception {
  System.setProperty("java.protocol.handler.pkgs","edu.wisc.ssec.mcidas");
  AreaFile f=new AreaFile(new URL("adde://adde.ucar.edu/imagedata?group=RTIMAGES&descr=GE-IR&pos=0&band=4&unit=BRIT&size=256 256&linele=1363 866 A&place=center"));
  AreaDirectory d=f.getAreaDirectory();
  if(d.getLines()!=256||d.getElements()!=256||d.getBands()[0]!=4)throw new IllegalArgumentException();
  int[][] pixels=f.getData()[0];BufferedImage img=new BufferedImage(256,256,BufferedImage.TYPE_BYTE_GRAY);
  int min=255,max=0;
  for(int y=0;y<256;y++)for(int x=0;x<256;x++){
   int v=pixels[y][x];if(v<0||v>255)throw new IllegalArgumentException();
   min=Math.min(min,v);max=Math.max(max,v);img.getRaster().setSample(x,y,0,v);
  }
  if(min==max)throw new IllegalArgumentException();
  ByteArrayOutputStream out=new ByteArrayOutputStream();ImageIO.write(img,"png",out);
  System.out.println("{\"time\":\""+d.getNominalTime().toInstant()+"\",\"min\":"+min+",\"max\":"+max+",\"png\":\""+Base64.getEncoder().encodeToString(out.toByteArray())+"\"}");
 }
}
