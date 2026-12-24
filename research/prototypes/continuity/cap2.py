# cap2.py OUT SCRIPT REPLIES argv… : run in a pty that answers the listed capability queries
import pty,os,sys,time,select,fcntl,termios,struct,re
out,script,rep=sys.argv[1],eval(sys.argv[2]),set(sys.argv[3].split(","))
A={"kitty":(rb"\x1b\[\?u",b"\x1b[?0u"),"da":(rb"\x1b\[0?c",b"\x1b[?62;22;52c"),"sync":(rb"\x1b\[\?2026\$p",b"\x1b[?2026;2$y"),"xtv":(rb"\x1b\[>0?q",b"\x1bP>|kiteline 0.6\x1b\\"),"bg":(rb"\x1b\]11;\?(?:\x07|\x1b\\)",b"\x1b]11;rgb:2020/2424/2c2c\x1b\\"),"theme":(rb"\x1b\[\?996n",b"\x1b[?997;1n"),"7501":(rb"\x1b\]7501;\?(?:\x07|\x1b\\)",b"\x1b]7501;?:states=idle,working,done,blocked,error:kinds=permission,question,auth\x1b\\")}
pid,fd=pty.fork()
if pid==0: os.execvp(sys.argv[4],sys.argv[4:])
fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack("HHHH",40,110,0,0)); t0=time.time(); f=open(out,"wb"); pos={k:0 for k in A}; buf=b""; i=0
while i<len(script):
    r,_,_=select.select([fd],[],[],.05)
    if r:
        try: d=os.read(fd,65536)
        except OSError: break
        f.write(d); buf+=d
        for k,(q,a) in A.items():
            for m in re.finditer(q,buf[pos[k]:]):
                if k in rep: os.write(fd,a)
            ms=[m.end() for m in re.finditer(q,buf[pos[k]:])]
            if ms: pos[k]+=ms[-1]
    if time.time()-t0>=script[i][0]: os.write(fd,script[i][1]) if script[i][1] else None; i+=1
os.kill(pid,15); f.close()
