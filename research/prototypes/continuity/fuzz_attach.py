import subprocess,sys,time,random,os,signal
srv,cli,n=sys.argv[1],sys.argv[2],int(sys.argv[3]); random.seed(7)
k=f"/var/tmp/kl-cont/fz{os.getpid()}"; env={**os.environ}; env.pop("TMUX",None)
def start():
    subprocess.run([srv,"-S",k,"-f","/dev/null","-u","new-session","-d","-s","kiteline","-x","80","-y","24","exec cat"],env=env,stderr=subprocess.DEVNULL); time.sleep(.1)
    return int(subprocess.run([srv,"-S",k,"display-message","-p","#{pid}"],capture_output=True,text=True).stdout)
pid=start(); dead=0
for i in range(n):
    sig=getattr(signal,sys.argv[4]) if len(sys.argv)>4 else random.choice([signal.SIGKILL,signal.SIGTERM])
    p=subprocess.Popen([cli,"-S",k,"-u","-C","attach-session","-f","flow-control","-t","kiteline"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env)
    time.sleep(random.random()*.012); p.send_signal(sig); p.stdin.close(); p.wait(); p.stdout.close()
    try: os.kill(pid,0)
    except ProcessLookupError: dead+=1; pid=start()
print(f"{n} killed attaches, server deaths {dead}"); subprocess.run([srv,"-S",k,"kill-server"])
