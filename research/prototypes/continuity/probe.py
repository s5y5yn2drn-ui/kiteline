import os,sys,termios,tty,select,time,json
Q={"DA1":"\x1b[c","DA2":"\x1b[>c","XTVERSION":"\x1b[>0q","kitty-keyboard":"\x1b[?u","sync2026":"\x1b[?2026$p","theme2031":"\x1b[?2031$p","focus1004":"\x1b[?1004$p","paste2004":"\x1b[?2004$p","grapheme2027":"\x1b[?2027$p","fg OSC10":"\x1b]10;?\x1b\\","bg OSC11":"\x1b]11;?\x1b\\","palette OSC4":"\x1b]4;1;?\x1b\\","clipboard OSC52":"\x1b]52;c;?\x1b\\","status 7501":"\x1b]7501;?\x1b\\","kitty graphics":"\x1b_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA\x1b\\","cell px 16t":"\x1b[16t","dark? 996":"\x1b[?996n","DECRQSS sgr":"\x1bP$qm\x1b\\"}
fd=0; old=termios.tcgetattr(fd); tty.setraw(fd); R={}
def drain(t):
    b=b""; e=time.time()+t
    while time.time()<e:
        r,_,_=select.select([fd],[],[],max(0,e-time.time()))
        if r: b+=os.read(fd,4096)
    return b
drain(.3)
for n,q in Q.items(): os.write(1,q.encode()); R[n]=drain(.35).decode("latin1").replace("\x1b","^[")
os.write(1,b"\x1b[>1u"); drain(.1); os.write(1,b"\x1b[?u"); R["kitty-kbd after push"]=drain(.35).decode("latin1").replace("\x1b","^["); os.write(1,b"\x1b[<u")
termios.tcsetattr(fd,termios.TCSADRAIN,old)
R["env"]={k:os.environ.get(k) for k in ("TERM","COLORTERM","TERM_PROGRAM","TERM_PROGRAM_VERSION","TMUX")}
json.dump(R,open(sys.argv[1],"w"),indent=1,ensure_ascii=False)
